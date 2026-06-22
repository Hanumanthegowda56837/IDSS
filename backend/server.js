// server.js
const express    = require('express');
const http       = require('http');
const { Server } = require('socket.io');
const session    = require('express-session');
const cors       = require('cors');
const path       = require('path');
const { v4: uuidv4 } = require('uuid');
const { initDB, stmts } = require('./db');

async function main() {
  await initDB();

  const packetEngine    = require('./packetEngine');
  const attackEngine    = require('./attackEngine');
  const detectionEngine = require('./detectionEngine');
  const authRoutes      = require('./routes/auth');
  const apiRoutes       = require('./routes/api');

  const app    = express();
  app.set('trust proxy', 1); // running behind Render's HTTPS proxy
  const server = http.createServer(app);

  // CORS: reflect the request origin. In production the React build is served
  // by THIS server (same origin), so requests are same-origin; this also lets
  // the local dev server on :3000 talk to the API during development.
  const corsOptions = { origin: true, credentials: true };

  const io     = new Server(server, {
    cors: corsOptions,
    pingTimeout: 60000,
  });

  const sessionMiddleware = session({
    secret: process.env.SESSION_SECRET || 'ids-sim-secret',
    resave:true,
    saveUninitialized:true,
    cookie:{ secure:false, httpOnly:true, maxAge:24*60*60*1000 },
  });

  app.use(cors(corsOptions));
  app.use(express.json());
  app.use(sessionMiddleware);
  app.use(express.static(path.join(__dirname,'../frontend/build')));
  app.use('/api/auth', authRoutes);
  app.use('/api', apiRoutes);
  app.get('*',(req,res)=>res.sendFile(path.join(__dirname,'../frontend/build/index.html')));

  io.use((socket,next)=>sessionMiddleware(socket.request, socket.request.res||{}, next));

  // ── Active defenses: attackId → { blockedBy, type } ──────────────────────
  const activeDefenses = new Map();

  function broadcastUsers() { io.emit('users', stmts.getAllUsers.all()); }
  function emitTo(username, event, data) { io.to(`user:${username}`).emit(event, data); }

  io.on('connection', (socket) => {
    const sess = socket.request.session;
    if (!sess?.userId) { socket.disconnect(); return; }

    const user = stmts.getUserByName.get(sess.username);
    if (!user) { socket.disconnect(); return; }

    socket.join(`user:${user.username}`);
    socket.data.user = user;
    console.log(`[Socket] ✓ ${user.username} (${user.ip}) connected`);
    broadcastUsers();

    // ── Launch attack ────────────────────────────────────────────────────────
    socket.on('attack:start', ({ type, targetId, protocol }) => {
      const allUsers = stmts.getAllUsers.all();
      const dst = allUsers.find(u => u.id === Number(targetId));
      if (!dst) { socket.emit('error_msg',`Target ${targetId} not found`); return; }

      // Check if target has an active firewall defense
      const firewallKey = `firewall:${dst.username}`;
      if (activeDefenses.has(firewallKey)) {
        socket.emit('defense:blocked', {
          message:`Your attack was BLOCKED by ${dst.username}'s firewall!`,
          defender: dst.username,
        });
        emitTo(dst.username, 'defense:success', {
          message:`Firewall blocked ${type} attack from ${user.username}!`,
          attacker: user.username, type,
        });
        return;
      }

      if (socket.data.activeAttackId) attackEngine.stop(socket.data.activeAttackId);

      const attackId = uuidv4();
      attackEngine.start(attackId, type, user, dst, allUsers, protocol);
      socket.data.activeAttackId = attackId;
      socket.data.attackTarget   = dst.username;

      socket.emit('attack:started',  { attackId, type, src:user.username, dst:dst.username });
      emitTo(dst.username, 'attack:incoming', { attackId, type, protocol, src:user.username, dst:dst.username });
      console.log(`[Attack] ${user.username} → ${dst.username} [${type}/${protocol||'auto'}]`);
    });

    // ── Stop attack ──────────────────────────────────────────────────────────
    socket.on('attack:stop', () => {
      if (socket.data.activeAttackId) {
        attackEngine.stop(socket.data.activeAttackId);
        socket.data.activeAttackId = null;
        const tgt = socket.data.attackTarget;
        socket.emit('attack:stopped');
        if (tgt) { emitTo(tgt,'attack:cleared',{src:user.username}); socket.data.attackTarget=null; }
      }
    });

    // ── DEFENSE ACTIONS ──────────────────────────────────────────────────────

    // 1. Firewall — blocks future attacks for 30 seconds
    socket.on('defense:firewall', () => {
      const key = `firewall:${user.username}`;
      if (activeDefenses.has(key)) {
        socket.emit('defense:status', { action:'firewall', status:'already_active' }); return;
      }
      activeDefenses.set(key, { activatedAt: Date.now() });
      stmts.insertDefense.run(user.username, 'all', 'firewall');
      socket.emit('defense:status', { action:'firewall', status:'active', duration:30 });
      socket.emit('defense:update', buildDefenseState(user.username, activeDefenses));
      console.log(`[Defense] ${user.username} activated FIREWALL`);

      // Auto-expire after 30s
      setTimeout(() => {
        activeDefenses.delete(key);
        socket.emit('defense:status', { action:'firewall', status:'expired' });
        socket.emit('defense:update', buildDefenseState(user.username, activeDefenses));
        console.log(`[Defense] ${user.username} firewall expired`);
      }, 30000);
    });

    // 2. Block specific IP / attacker (if under attack)
    socket.on('defense:block_ip', ({ attackerUsername }) => {
      if (!attackerUsername) return;
      const key = `block:${user.username}:${attackerUsername}`;
      activeDefenses.set(key, { activatedAt: Date.now(), attacker: attackerUsername });
      stmts.insertDefense.run(user.username, attackerUsername, 'block_ip');

      // Find and stop the attacker's attack on this user
      for (const [sid, s] of io.sockets.sockets) {
        if (s.data.user?.username === attackerUsername && s.data.attackTarget === user.username) {
          attackEngine.stop(s.data.activeAttackId);
          s.data.activeAttackId = null;
          s.emit('defense:blocked', {
            message:`Your attack on ${user.username} was BLOCKED — IP banned!`,
            defender: user.username,
          });
          break;
        }
      }

      emitTo(attackerUsername, 'defense:blocked', {
        message:`Your IP was blocked by ${user.username}!`,
        defender: user.username,
      });
      socket.emit('defense:status', { action:'block_ip', status:'active', attacker:attackerUsername });
      socket.emit('defense:update', buildDefenseState(user.username, activeDefenses));
      socket.emit('attack:cleared', { src: attackerUsername }); // clear victim banner
      console.log(`[Defense] ${user.username} blocked IP of ${attackerUsername}`);

      // Auto-expire after 60s
      setTimeout(() => {
        activeDefenses.delete(key);
        socket.emit('defense:update', buildDefenseState(user.username, activeDefenses));
      }, 60000);
    });

    // 3. Honeypot — redirect attacker to fake decoy (notify attacker they "succeeded" but it's fake)
    socket.on('defense:honeypot', ({ attackerUsername }) => {
      if (!attackerUsername) return;
      const key = `honeypot:${user.username}`;
      activeDefenses.set(key, { activatedAt: Date.now() });
      stmts.insertDefense.run(user.username, attackerUsername, 'honeypot');

      emitTo(attackerUsername, 'defense:honeypot_triggered', {
        message:`⚠ Honeypot detected! ${user.username} trapped your connection in a decoy system.`,
        defender: user.username,
      });
      socket.emit('defense:status', { action:'honeypot', status:'active', attacker:attackerUsername });
      socket.emit('defense:update', buildDefenseState(user.username, activeDefenses));
      console.log(`[Defense] ${user.username} deployed honeypot against ${attackerUsername}`);

      setTimeout(() => {
        activeDefenses.delete(key);
        socket.emit('defense:update', buildDefenseState(user.username, activeDefenses));
      }, 45000);
    });

    // 4. Rate Limiter — throttle incoming packets (simulated)
    socket.on('defense:rate_limit', () => {
      const key = `ratelimit:${user.username}`;
      activeDefenses.set(key, { activatedAt: Date.now() });
      stmts.insertDefense.run(user.username, 'all', 'rate_limit');
      socket.emit('defense:status', { action:'rate_limit', status:'active', duration:20 });
      socket.emit('defense:update', buildDefenseState(user.username, activeDefenses));
      console.log(`[Defense] ${user.username} activated RATE LIMITER`);

      setTimeout(() => {
        activeDefenses.delete(key);
        socket.emit('defense:update', buildDefenseState(user.username, activeDefenses));
      }, 20000);
    });

    // 5. Trace attacker
    socket.on('defense:trace', ({ attackerUsername }) => {
      if (!attackerUsername) return;
      const allUsers = stmts.getAllUsers.all();
      const attacker = allUsers.find(u => u.username === attackerUsername);
      stmts.insertDefense.run(user.username, attackerUsername, 'trace');
      socket.emit('defense:trace_result', {
        attacker: attackerUsername,
        ip: attacker?.ip || 'unknown',
        location: `Node ${attacker?.ip || '?'} — Internal Network`,
        timestamp: new Date().toISOString(),
        hops: [user.ip, '192.168.0.254', attacker?.ip || '?'],
      });
      console.log(`[Defense] ${user.username} traced ${attackerUsername}`);
    });

    // Disconnect
    socket.on('disconnect', () => {
      console.log(`[Socket] ${user.username} disconnected`);
      if (socket.data.activeAttackId) {
        const tgt = socket.data.attackTarget;
        attackEngine.stop(socket.data.activeAttackId);
        if (tgt) emitTo(tgt,'attack:cleared',{src:user.username});
      }
      try { stmts.setOffline.run(user.id); } catch(e) {}
      broadcastUsers();
    });
  });

  // ── Engine wiring ─────────────────────────────────────────────────────────
  packetEngine.on('packet', (pkt) => {
    detectionEngine.analyze(pkt);
    io.emit('packet', pkt);
  });

  detectionEngine.on('alert', (alert) => {
    if (alert.dst_user) emitTo(alert.dst_user, 'alert', { ...alert, role:'victim' });
    if (alert.src_user && alert.src_user !== 'botnet') emitTo(alert.src_user, 'alert', { ...alert, role:'attacker' });
    io.emit('alert:global', alert);
  });

  setInterval(() => packetEngine.setUsers(stmts.getAllUsers.all()), 3000);
  packetEngine.setUsers(stmts.getAllUsers.all());
  packetEngine.start();

  const PORT = process.env.PORT || 4000;
  server.listen(PORT, () => {
    console.log(`\n╔══════════════════════════════════╗`);
    console.log(`║  IDS Simulator  :${PORT}          ║`);
    console.log(`╚══════════════════════════════════╝\n`);
  });
}

function buildDefenseState(username, activeDefenses) {
  return {
    firewall:   activeDefenses.has(`firewall:${username}`),
    rateLimit:  activeDefenses.has(`ratelimit:${username}`),
    honeypot:   activeDefenses.has(`honeypot:${username}`),
    blockedIPs: [...activeDefenses.keys()]
      .filter(k => k.startsWith(`block:${username}:`))
      .map(k => k.split(':')[2]),
  };
}

main().catch(err => { console.error('[FATAL]', err); process.exit(1); });
