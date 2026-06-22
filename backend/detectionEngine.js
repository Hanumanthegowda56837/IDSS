// detectionEngine.js — Rule-based IDS with fixed severity and shorter cooldown
const { EventEmitter } = require('events');
const { stmts } = require('./db');

class DetectionEngine extends EventEmitter {
  constructor() {
    super();
    this.windowMs = 2000;        // 2 second sliding window
    this.cooldownMs = 3000;      // alert every 3s per attack key
    this.recent = [];            // packets in window
    this.lastAlert = new Map();  // key → timestamp
  }

  analyze(pkt) {
    const now = Date.now();
    this.recent.push({ ...pkt, _ts: now });
    // Prune old
    const cutoff = now - this.windowMs;
    this.recent = this.recent.filter(p => p._ts >= cutoff);

    const alerts = [
      ...this._ddos(),
      ...this._dos(),
      ...this._emailSpoof(pkt),
      ...this._mitm(pkt),
      ...this._sqli(pkt),
    ];
    alerts.forEach(a => this._fire(a));
  }

  _ddos() {
    const byDst = {};
    this.recent.forEach(p => {
      (byDst[p.dst_ip] = byDst[p.dst_ip] || []).push(p);
    });
    const alerts = [];
    for (const [dst_ip, pkts] of Object.entries(byDst)) {
      const srcs = new Set(pkts.map(p => p.src_ip));
      if (srcs.size >= 4 && pkts.length >= 10) {
        alerts.push({
          attack_type:'DDoS', severity:'HIGH',
          confidence: Math.min(0.99, 0.7 + srcs.size * 0.04),
          description:`DDoS: ${pkts.length} pkts from ${srcs.size} sources → ${pkts[0].dst_user||dst_ip}`,
          src_user:'botnet', dst_user: pkts[0].dst_user||dst_ip,
          _key:`DDoS:${dst_ip}`,
        });
      }
    }
    return alerts;
  }

  _dos() {
    const byPair = {};
    this.recent.forEach(p => {
      const k = `${p.src_ip}|${p.dst_ip}`;
      (byPair[k] = byPair[k] || []).push(p);
    });
    const alerts = [];
    for (const [, pkts] of Object.entries(byPair)) {
      const srcs = new Set(pkts.map(p => p.src_ip));
      if (srcs.size === 1 && pkts.length >= 8) {
        alerts.push({
          attack_type:'DoS', severity:'HIGH',
          confidence: Math.min(0.97, 0.75 + pkts.length * 0.01),
          description:`DoS flood: ${pkts.length} pkts — ${pkts[0].src_user||pkts[0].src_ip} → ${pkts[0].dst_user||pkts[0].dst_ip}`,
          src_user: pkts[0].src_user, dst_user: pkts[0].dst_user,
          _key:`DoS:${pkts[0].src_ip}:${pkts[0].dst_ip}`,
        });
      }
    }
    return alerts;
  }

  _emailSpoof(pkt) {
    if (pkt.protocol !== 'SMTP' || !pkt.payload) return [];
    const fromMatch    = pkt.payload.match(/MAIL FROM:\s*[<]?([^>\s\n]+)/i);
    const replyMatch   = pkt.payload.match(/Reply-To:\s*([^\s\n]+)/i);
    const originMatch  = pkt.payload.match(/X-Originating-IP:/i);
    if (!fromMatch) return [];
    const fromDomain  = fromMatch[1].split('@')[1] || '';
    const replyDomain = replyMatch ? (replyMatch[1].split('@')[1] || '') : '';
    if ((replyDomain && fromDomain !== replyDomain) || originMatch) {
      return [{
        attack_type:'EmailSpoof', severity:'MEDIUM',
        confidence:0.88,
        description:`Email spoofing: MAIL FROM <${fromMatch[1]}> mismatched with Reply-To from ${pkt.src_user}`,
        src_user:pkt.src_user, dst_user:pkt.dst_user,
        _key:`EmailSpoof:${pkt.src_ip}`,
      }];
    }
    return [];
  }

  _mitm(pkt) {
    if (!pkt.original_payload || pkt.attack_tag !== 'MITM') return [];
    return [{
      attack_type:'MITM', severity:'HIGH', confidence:0.99,
      description:`MITM: payload modified on ${pkt.src_user}→${pkt.dst_user} (actor: ${pkt.mitm_actor||'unknown'})`,
      src_user:pkt.src_user, dst_user:pkt.dst_user,
      _key:`MITM:${pkt.src_ip}:${pkt.dst_ip}`,
    }];
  }

  _sqli(pkt) {
    if (!pkt.payload) return [];
    const patterns = [
      /'\s*OR\s+['"]?\w+['"]?\s*=\s*['"]?\w+/i,
      /;\s*(DROP|DELETE|INSERT|UPDATE)\s+/i,
      /UNION\s+SELECT/i, /xp_cmdshell/i, /'\s*--/,
    ];
    if (patterns.some(re => re.test(pkt.payload))) {
      return [{
        attack_type:'SQLi', severity:'HIGH', confidence:0.97,
        description:`SQL Injection: malicious query from ${pkt.src_user} → ${pkt.dst_user}`,
        src_user:pkt.src_user, dst_user:pkt.dst_user,
        _key:`SQLi:${pkt.src_ip}`,
      }];
    }
    return [];
  }

  _fire(alert) {
    const now = Date.now();
    const last = this.lastAlert.get(alert._key) || 0;
    if (now - last < this.cooldownMs) return;
    this.lastAlert.set(alert._key, now);

    const { _key, ...clean } = alert;
    clean.timestamp = new Date().toISOString();

    try { stmts.insertAlert.run(clean); } catch(e) {}

    console.log(`[IDS] ${clean.severity} ALERT — ${clean.attack_type}: ${clean.description}`);
    this.emit('alert', clean);
  }
}

module.exports = new DetectionEngine();
