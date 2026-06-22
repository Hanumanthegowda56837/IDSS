// routes/api.js
const express = require('express');
const router  = express.Router();
const { stmts } = require('../db');

function requireAuth(req, res, next) {
  if (!req.session.userId) return res.status(401).json({ error:'Not authenticated' });
  next();
}

router.get('/users',        requireAuth, (_,res) => res.json(stmts.getAllUsers.all()));
router.get('/users/online', requireAuth, (_,res) => res.json(stmts.getOnlineUsers.all()));
router.get('/packets',      requireAuth, (req,res) => {
  const limit = Math.min(parseInt(req.query.limit)||200, 1000);
  res.json(stmts.getRecentPackets.all(limit));
});
router.get('/alerts',  requireAuth, (_,res) => res.json(stmts.getRecentAlerts.all()));
router.get('/attacks', requireAuth, (_,res) => res.json(stmts.getRecentAttacks.all()));
router.get('/defense', requireAuth, (_,res) => res.json(stmts.getDefenseLog.all()));

module.exports = router;
