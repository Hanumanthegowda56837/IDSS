// routes/auth.js
const express = require('express');
const router  = express.Router();
const { stmts } = require('../db');

router.post('/login', (req, res) => {
  const { username } = req.body;
  if (!username || typeof username !== 'string')
    return res.status(400).json({ error: 'Username required' });

  const clean = username.trim().toLowerCase().replace(/[^a-z0-9_]/g,'');
  if (clean.length < 2 || clean.length > 20)
    return res.status(400).json({ error: 'Username must be 2-20 alphanumeric chars' });

  // Try to find existing user
  let user = stmts.getUserByName.get(clean);

  if (!user) {
    // Assign next free IP
    const all = stmts.getAllUsers.all();
    const used = new Set(all.map(u => u.ip));
    let ip = null;
    for (let i = 1; i <= 254; i++) {
      const c = `192.168.0.${i}`;
      if (!used.has(c)) { ip = c; break; }
    }
    if (!ip) return res.status(503).json({ error: 'Network full (max 254 users)' });

    stmts.insertUser.run(clean, ip);   // insertUser now calls saveToDisk() immediately
    user = stmts.getUserByName.get(clean);

    if (!user) {
      // Fallback: query by IP
      const rows = stmts.getAllUsers.all();
      user = rows.find(u => u.username === clean) || null;
    }
    if (!user) return res.status(500).json({ error: 'Failed to create user — try again' });
    console.log(`[Auth] New user created: ${user.username} @ ${user.ip}`);
  } else {
    console.log(`[Auth] Existing user login: ${user.username} @ ${user.ip}`);
  }

  stmts.setOnline.run(req.sessionID, user.id);
  req.session.userId   = user.id;
  req.session.username = user.username;

  res.json({ id: user.id, username: user.username, ip: user.ip });
});

router.post('/logout', (req, res) => {
  if (req.session.userId) stmts.setOffline.run(req.session.userId);
  req.session.destroy(() => res.json({ ok: true }));
});

router.get('/me', (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Not logged in' });
  const user = stmts.getUserByName.get(req.session.username);
  if (!user) return res.status(404).json({ error: 'User not found' });
  res.json({ id: user.id, username: user.username, ip: user.ip });
});

module.exports = router;
