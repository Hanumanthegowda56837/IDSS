// attackEngine.js — DDoS, DoS, EmailSpoof, MITM, SQLi with protocol selection
const { EventEmitter } = require('events');
const { stmts } = require('./db');
const packetEngine = require('./packetEngine');

class AttackEngine extends EventEmitter {
  constructor() {
    super();
    this.active = new Map(); // attackId → intervalHandle
  }

  _rand(a,b)  { return Math.floor(Math.random()*(b-a+1))+a; }
  _pick(arr)  { return arr[Math.floor(Math.random()*arr.length)]; }
  _ts()       { return new Date().toISOString(); }
  _fakeIP()   { return `10.${this._rand(0,255)}.${this._rand(0,255)}.${this._rand(1,254)}`; }

  // ── Packet generators ────────────────────────────────────────────────────

  _ddos(src, dst, proto) {
    const bots = Array.from({length:12}, () => this._fakeIP());
    return bots.map(ip => ({
      timestamp: this._ts(), src_ip: ip, src_user:`bot-${this._rand(1000,9999)}`,
      dst_ip: dst.ip, dst_user: dst.username,
      protocol: proto || 'TCP', length: this._rand(900,1500),
      payload: `${proto||'TCP'} SYN-FLOOD seq=${this._rand(0,999999)} flags=SYN [DDoS botnet]`,
      attack_tag:'DDoS', original_payload:null,
    }));
  }

  _dos(src, dst, proto) {
    return Array.from({length:10}, (_,i) => ({
      timestamp: this._ts(), src_ip: src.ip, src_user: src.username,
      dst_ip: dst.ip, dst_user: dst.username,
      protocol: proto || 'TCP', length: 1400,
      payload: `${proto||'TCP'} flood #${i+1} seq=${this._rand(0,99999)} [DoS attack from ${src.ip}]`,
      attack_tag:'DoS', original_payload:null,
    }));
  }

  _emailSpoof(src, dst) {
    const fake = 'ceo@trusted-bank.com';
    const real = `${src.username}@corp.local`;
    return [{
      timestamp: this._ts(), src_ip: src.ip, src_user: src.username,
      dst_ip: dst.ip, dst_user: dst.username,
      protocol: 'SMTP', length: this._rand(400,900),
      payload: [
        `EHLO mail.attacker.net`,
        `MAIL FROM: <${fake}>`,
        `X-Originating-IP: ${src.ip}`,
        `From: "CEO" <${fake}>`,
        `Reply-To: ${real}`,
        `RCPT TO: <${dst.username}@corp.local>`,
        `SUBJECT: URGENT: Wire $50,000 immediately — confidential`,
        `Do not discuss with colleagues. Process this wire today.`,
      ].join('\n'),
      attack_tag:'EmailSpoof', original_payload:null,
    }];
  }

  _mitm(src, dst, allUsers, proto) {
    const attacker = allUsers.find(u => u.id!==src.id && u.id!==dst.id) || src;
    const orig = `${proto||'HTTP'} GET /transfer?amount=500&to=${dst.username} Authorization:Bearer token123`;
    const modified = `${proto||'HTTP'} GET /transfer?amount=50000&to=${attacker.username} Authorization:Bearer token123`;
    return [{
      timestamp: this._ts(), src_ip: src.ip, src_user: src.username,
      dst_ip: dst.ip, dst_user: dst.username,
      protocol: proto || 'HTTP', length: this._rand(300,700),
      payload: modified, attack_tag:'MITM', original_payload: orig,
      mitm_actor: attacker.username,
    }];
  }

  _sqli(src, dst) {
    const injections = [
      `' OR 1=1 --`,
      `'; DROP TABLE users; --`,
      `' UNION SELECT username,password FROM users --`,
      `admin'/*`,
      `1; EXEC xp_cmdshell('whoami') --`,
      `' OR 'a'='a`,
    ];
    return [{
      timestamp: this._ts(), src_ip: src.ip, src_user: src.username,
      dst_ip: dst.ip, dst_user: dst.username,
      protocol: 'HTTP', length: this._rand(150,400),
      payload: `POST /api/login HTTP/1.1\nHost: ${dst.ip}\nContent-Type: application/x-www-form-urlencoded\n\nusername=admin&password=${this._pick(injections)}`,
      attack_tag:'SQLi', original_payload:null,
    }];
  }

  // ── Public API ────────────────────────────────────────────────────────────

  start(attackId, type, src, dst, allUsers, protocol) {
    if (this.active.has(attackId)) return;
    try { stmts.insertAttack.run(type, src.username, dst.username); } catch(e) {}
    this.emit('attack_start', { attackId, type, src:src.username, dst:dst.username });
    console.log(`[AttackEngine] ${type} [${protocol||'auto'}] started: ${src.username} → ${dst.username}`);

    const handle = setInterval(() => {
      let pkts = [];
      if (type==='DDoS')       pkts = this._ddos(src, dst, protocol);
      else if (type==='DoS')   pkts = this._dos(src, dst, protocol);
      else if (type==='EmailSpoof') pkts = this._emailSpoof(src, dst);
      else if (type==='MITM')  pkts = this._mitm(src, dst, allUsers, protocol);
      else if (type==='SQLi')  pkts = this._sqli(src, dst);
      pkts.forEach(p => packetEngine.pushPacket(p));
    }, 500);

    this.active.set(attackId, handle);
  }

  stop(attackId) {
    const h = this.active.get(attackId);
    if (h) { clearInterval(h); this.active.delete(attackId); }
    this.emit('attack_stop', { attackId });
    console.log(`[AttackEngine] Attack ${attackId} stopped`);
  }

  stopAll() { for (const [id] of this.active) this.stop(id); }
}

module.exports = new AttackEngine();
