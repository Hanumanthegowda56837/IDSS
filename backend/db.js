// db.js — sql.js SQLite, synchronous save, no seed overwrite on reload
const initSqlJs = require('sql.js');
const fs   = require('fs');
const path = require('path');

const DB_PATH = path.join(__dirname, 'ids_simulator.db');
let db = null;

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS users (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    username   TEXT    NOT NULL UNIQUE,
    ip         TEXT    NOT NULL UNIQUE,
    session_id TEXT,
    is_online  INTEGER NOT NULL DEFAULT 0,
    created_at TEXT    NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS packets (
    id               INTEGER PRIMARY KEY AUTOINCREMENT,
    timestamp        TEXT    NOT NULL,
    src_ip           TEXT    NOT NULL,
    src_user         TEXT,
    dst_ip           TEXT    NOT NULL,
    dst_user         TEXT,
    protocol         TEXT    NOT NULL,
    length           INTEGER NOT NULL,
    payload          TEXT,
    attack_tag       TEXT,
    original_payload TEXT
  );
  CREATE TABLE IF NOT EXISTS attacks (
    id        INTEGER PRIMARY KEY AUTOINCREMENT,
    type      TEXT NOT NULL,
    source    TEXT NOT NULL,
    target    TEXT NOT NULL,
    timestamp TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS alerts (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    attack_type TEXT NOT NULL,
    severity    TEXT NOT NULL,
    confidence  REAL NOT NULL,
    description TEXT,
    src_user    TEXT,
    dst_user    TEXT,
    timestamp   TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS defense_log (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    defender    TEXT NOT NULL,
    attacker    TEXT NOT NULL,
    action      TEXT NOT NULL,
    timestamp   TEXT NOT NULL DEFAULT (datetime('now'))
  );
`;

// Only seed if users table is empty (so new usernames persist across restarts)
const SEED_USERS = [
  { username:'alice', ip:'192.168.0.1' },
  { username:'bob',   ip:'192.168.0.2' },
  { username:'carol', ip:'192.168.0.3' },
  { username:'dave',  ip:'192.168.0.4' },
  { username:'eve',   ip:'192.168.0.5' },
];

// ── Save helpers ──────────────────────────────────────────────────────────────
let saveTimer = null;
function saveToDisk() {
  if (!db) return;
  try {
    const data = db.export();
    fs.writeFileSync(DB_PATH, Buffer.from(data));
  } catch(e) { console.error('[DB] save error:', e.message); }
}
function scheduleSave() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => { saveTimer = null; saveToDisk(); }, 1500);
}

// ── Query helpers ─────────────────────────────────────────────────────────────
function run(sql, params = []) {
  db.run(sql, params);
  scheduleSave();
}
function get(sql, params = []) {
  const stmt = db.prepare(sql);
  stmt.bind(params);
  const row = stmt.step() ? stmt.getAsObject() : null;
  stmt.free();
  return row;
}
function all(sql, params = []) {
  const stmt = db.prepare(sql);
  stmt.bind(params);
  const rows = [];
  while (stmt.step()) rows.push(stmt.getAsObject());
  stmt.free();
  return rows;
}

// ── Prepared statement API ────────────────────────────────────────────────────
const stmts = {
  // Users
  getUserByName:    { get: (u)   => get(`SELECT * FROM users WHERE username=?`,[u]) },
  getUserBySession: { get: (s)   => get(`SELECT * FROM users WHERE session_id=?`,[s]) },
  getUserById:      { get: (id)  => get(`SELECT * FROM users WHERE id=?`,[id]) },
  getAllUsers:       { all: ()    => all(`SELECT id,username,ip,is_online FROM users ORDER BY id`) },
  getOnlineUsers:   { all: ()    => all(`SELECT id,username,ip,is_online FROM users WHERE is_online=1`) },
  setOnline:        { run: (sid,id) => run(`UPDATE users SET is_online=1,session_id=? WHERE id=?`,[sid,id]) },
  setOffline:       { run: (id)  => run(`UPDATE users SET is_online=0,session_id=NULL WHERE id=?`,[id]) },
  insertUser: {
    run: (username, ip) => {
      run(`INSERT OR IGNORE INTO users (username,ip) VALUES (?,?)`,[username,ip]);
      // Force immediate save so next get() sees it
      saveToDisk();
    }
  },

  // Packets
  insertPacket: {
    run: (pkt) => {
      run(
        `INSERT INTO packets (timestamp,src_ip,src_user,dst_ip,dst_user,protocol,length,payload,attack_tag,original_payload)
         VALUES (?,?,?,?,?,?,?,?,?,?)`,
        [pkt.timestamp,pkt.src_ip,pkt.src_user||null,pkt.dst_ip,pkt.dst_user||null,
         pkt.protocol,pkt.length,pkt.payload||null,pkt.attack_tag||null,pkt.original_payload||null]
      );
      const r = get(`SELECT last_insert_rowid() as id`);
      return { lastInsertRowid: r ? r.id : Date.now() };
    }
  },
  getRecentPackets: { all: (limit) => all(`SELECT * FROM packets ORDER BY id DESC LIMIT ?`,[limit]) },

  // Attacks
  insertAttack:     { run: (type,source,target) => run(`INSERT INTO attacks (type,source,target) VALUES (?,?,?)`,[type,source,target]) },
  getRecentAttacks: { all: () => all(`SELECT * FROM attacks ORDER BY id DESC LIMIT 50`) },

  // Alerts
  insertAlert: {
    run: (a) => run(
      `INSERT INTO alerts (attack_type,severity,confidence,description,src_user,dst_user) VALUES (?,?,?,?,?,?)`,
      [a.attack_type,a.severity,a.confidence,a.description||null,a.src_user||null,a.dst_user||null]
    )
  },
  getRecentAlerts: { all: () => all(`SELECT * FROM alerts ORDER BY id DESC LIMIT 100`) },

  // Defense log
  insertDefense: { run: (defender,attacker,action) => run(`INSERT INTO defense_log (defender,attacker,action) VALUES (?,?,?)`,[defender,attacker,action]) },
  getDefenseLog: { all: () => all(`SELECT * FROM defense_log ORDER BY id DESC LIMIT 50`) },
};

// ── Init ──────────────────────────────────────────────────────────────────────
async function initDB() {
  const SQL = await initSqlJs();

  if (fs.existsSync(DB_PATH)) {
    db = new SQL.Database(fs.readFileSync(DB_PATH));
    console.log('[DB] Loaded existing database —', DB_PATH);
  } else {
    db = new SQL.Database();
    console.log('[DB] Created new database —', DB_PATH);
  }

  db.run(SCHEMA);

  // Only seed if the table is empty (preserves custom usernames across restarts)
  const existing = all(`SELECT COUNT(*) as n FROM users`);
  if (!existing[0] || existing[0].n === 0) {
    SEED_USERS.forEach(u => run(`INSERT OR IGNORE INTO users (username,ip) VALUES (?,?)`,[u.username,u.ip]));
    console.log('[DB] Seeded default users');
  } else {
    console.log('[DB] Found existing users, skipping seed');
  }

  saveToDisk();
  console.log('[DB] Ready');
  return { db, stmts };
}

module.exports = { initDB, stmts, saveToDisk };
