// packetEngine.js — Continuous normal traffic at real-time rate
const { EventEmitter } = require('events');
const { stmts } = require('./db');

class PacketEngine extends EventEmitter {
  constructor() {
    super();
    this.users = [];
    this.running = false;
    this.interval = null;
    this.tickMs = 500;   // emit every 500ms
    this.pktPerTick = 3; // ~6 pps normal
  }

  setUsers(users) { this.users = users; }

  _rand(a,b) { return Math.floor(Math.random()*(b-a+1))+a; }
  _pick(arr)  { return arr[Math.floor(Math.random()*arr.length)]; }
  _ts()       { return new Date().toISOString(); }

  _pair() {
    if (this.users.length < 2) return null;
    const src = this._pick(this.users);
    let dst = this._pick(this.users);
    let tries = 0;
    while (dst.id === src.id && tries++ < 10) dst = this._pick(this.users);
    if (dst.id === src.id) return null;
    return { src, dst };
  }

  buildNormalPacket(src, dst) {
    const proto = this._pick(['HTTP','TCP','UDP','SMTP','MQTT']);
    const payloads = {
      HTTP:  `GET /api/data/${this._rand(1,99)} HTTP/1.1 Host:${dst.ip} Accept:application/json`,
      TCP:   `SYN seq=${this._rand(1000,99999)} ack=0 win=65535 flags=SYN`,
      UDP:   `DATA len=${this._rand(64,512)} checksum=0x${this._rand(1000,9999).toString(16).padStart(4,'0')}`,
      SMTP:  `EHLO mail.corp.local\nMAIL FROM:<${src.username}@corp.local>\nRCPT TO:<${dst.username}@corp.local>\nSUBJECT: Daily report`,
      MQTT:  `PUBLISH topic=/sensors/node${this._rand(1,20)} {"temp":${this._rand(18,35)},"hum":${this._rand(30,80)}} qos=0`,
    };
    return {
      timestamp: this._ts(), src_ip: src.ip, src_user: src.username,
      dst_ip: dst.ip, dst_user: dst.username,
      protocol: proto, length: this._rand(64,1500),
      payload: payloads[proto], attack_tag: null, original_payload: null,
    };
  }

  _emit(pkt) {
    try {
      const r = stmts.insertPacket.run(pkt);
      pkt.id = r.lastInsertRowid;
    } catch(e) { pkt.id = Date.now() + Math.random(); }
    this.emit('packet', pkt);
    return pkt;
  }

  pushPacket(pkt) { return this._emit(pkt); }

  start() {
    if (this.running) return;
    this.running = true;
    this.interval = setInterval(() => {
      if (this.users.length < 2) return;
      const n = this._rand(1, this.pktPerTick);
      for (let i = 0; i < n; i++) {
        const pair = this._pair();
        if (pair) this._emit(this.buildNormalPacket(pair.src, pair.dst));
      }
    }, this.tickMs);
    console.log('[PacketEngine] Started — normal traffic flowing');
  }

  stop() {
    this.running = false;
    clearInterval(this.interval);
    console.log('[PacketEngine] Stopped');
  }
}

module.exports = new PacketEngine();
