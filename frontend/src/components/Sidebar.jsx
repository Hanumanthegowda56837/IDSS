// Sidebar.jsx — Shows attack console for attacker, defense status for victim
import React, { useState, useEffect } from 'react';

const ATTACKS = [
  { id: 'DDoS',       label: 'DDoS Attack',      desc: 'Botnet flood, multiple IPs',   protocols: ['TCP','UDP','HTTP'] },
  { id: 'DoS',        label: 'DoS Flood',         desc: 'Single-source packet flood',   protocols: ['TCP','UDP','ICMP'] },
  { id: 'EmailSpoof', label: 'Email Spoofing',     desc: 'Fake SMTP sender mismatch',    protocols: ['SMTP'] },
  { id: 'MITM',       label: 'Man-in-the-Middle', desc: 'Intercept & modify payload',   protocols: ['HTTP','TCP'] },
  { id: 'SQLi',       label: 'SQL Injection',      desc: 'Malicious SQL in HTTP body',   protocols: ['HTTP'] },
];

const PROTO_COLORS = { HTTP:'#00c8ff', TCP:'#8a5cff', UDP:'#00e676', SMTP:'#ffb300', MQTT:'#ff3d57', ICMP:'#f97316' };
const ALL_PROTOCOLS = ['HTTP','TCP','UDP','SMTP','MQTT'];
const SEV_COLOR = s => s==='HIGH' ? '#ff3d57' : s==='MEDIUM'||s==='MED' ? '#ffb300' : '#00e676';

export default function Sidebar({ user, users, protoStats, myAttack, incomingAttack, onLaunch, onStop }) {
  const [selectedType, setSelectedType]       = useState('DDoS');
  const [selectedProtocol, setSelectedProtocol] = useState('TCP');
  const [targetId, setTargetId]               = useState('');

  const targets = users.filter(u => u.id !== user?.id);

  useEffect(() => {
    if (targets.length > 0 && !targetId) setTargetId(String(targets[0].id));
  }, [users]); // eslint-disable-line

  useEffect(() => {
    const atk = ATTACKS.find(a => a.id === selectedType);
    if (atk && !atk.protocols.includes(selectedProtocol)) setSelectedProtocol(atk.protocols[0]);
  }, [selectedType]); // eslint-disable-line

  const handleLaunch = () => {
    const tid = targetId || (targets[0] ? String(targets[0].id) : '');
    if (!tid) { alert('Open another tab and log in as a different user first!'); return; }
    onLaunch(selectedType, Number(tid), selectedProtocol);
  };

  const currentAtk = ATTACKS.find(a => a.id === selectedType);
  const totalPkts = Object.values(protoStats).reduce((a,b)=>a+b,0) || 1;

  return (
    <div style={S.root}>

      {/* === VICTIM ALERT BANNER === */}
      {incomingAttack && (
        <div style={S.victimBanner}>
          <div style={{ fontSize:18, marginBottom:4 }}>🚨</div>
          <div style={{ fontWeight:700, color:'#ff3d57', fontSize:12, marginBottom:2 }}>UNDER ATTACK</div>
          <div style={{ fontSize:10, color:'#fca5a5' }}>{incomingAttack.type} from</div>
          <div style={{ fontSize:13, fontWeight:700, color:'#fff', margin:'2px 0' }}>{incomingAttack.src}</div>
          <div style={{ fontSize:9, color:'#fca5a5' }}>Protocol: {incomingAttack.protocol || 'auto'}</div>
          <div style={{ marginTop:8, fontSize:9, color:'#ff3d57', animation:'blink 1s infinite' }}>
            ● IDS monitoring active
          </div>
        </div>
      )}

      {/* === ATTACKER STATUS BANNER === */}
      {myAttack && !incomingAttack && (
        <div style={S.attackerBanner}>
          <div style={{ fontSize:12, marginBottom:2 }}>⚡</div>
          <div style={{ fontWeight:700, color:'#ffb300', fontSize:11 }}>ATTACKING</div>
          <div style={{ fontSize:10, color:'#fde68a', marginTop:2 }}>
            {myAttack.type} → <strong>{myAttack.dst}</strong>
          </div>
        </div>
      )}

      {/* Network Nodes */}
      <div style={S.section}>
        <div style={S.label}>Network Nodes</div>
        {users.map(u => {
          const isMe     = u.id === user?.id;
          const isTarget = myAttack?.dst === u.username;
          const isAttacker = incomingAttack?.src === u.username;
          return (
            <div key={u.id} style={{
              ...S.nodeCard,
              borderColor: isAttacker ? '#ff3d57' : isTarget ? '#ffb300' : isMe ? '#8a5cff' : '#2a2d3a',
              background:  isAttacker ? 'rgba(255,61,87,0.06)' : isTarget ? 'rgba(255,179,0,0.05)' : '#1a1d26',
            }}>
              <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center' }}>
                <span style={{ fontWeight:600, fontSize:12, color:'#e2e8f0' }}>
                  {u.username}
                  {isMe      && <span style={{ color:'#8a5cff', fontSize:9, marginLeft:5 }}>YOU</span>}
                  {isTarget  && <span style={{ color:'#ffb300', fontSize:9, marginLeft:5 }}>TARGET</span>}
                  {isAttacker && <span style={{ color:'#ff3d57', fontSize:9, marginLeft:5 }}>ATTACKER</span>}
                </span>
                <span style={{
                  width:6, height:6, borderRadius:'50%', display:'inline-block',
                  background: u.is_online ? '#00e676' : '#374151',
                  boxShadow: u.is_online ? '0 0 5px #00e676' : '',
                }} />
              </div>
              <div style={{ color:'#00c8ff', fontSize:10, marginTop:2 }}>{u.ip}</div>
            </div>
          );
        })}
        {targets.length === 0 && (
          <div style={{ fontSize:10, color:'#ffb300', background:'rgba(255,179,0,0.07)', border:'1px solid rgba(255,179,0,0.2)', borderRadius:6, padding:'8px 10px', marginTop:4, lineHeight:1.6 }}>
            ⚠ Open another tab &amp; log in as a different user to enable attacks
          </div>
        )}
      </div>

      {/* Protocol Mix */}
      <div style={S.section}>
        <div style={S.label}>Live Protocol Mix</div>
        {ALL_PROTOCOLS.map(proto => {
          const count = protoStats[proto] || 0;
          const pct = Math.round(count / totalPkts * 100);
          return (
            <div key={proto} style={{ display:'flex', alignItems:'center', gap:6, marginBottom:5 }}>
              <span style={{ width:34, fontSize:9, color:PROTO_COLORS[proto], fontWeight:600 }}>{proto}</span>
              <div style={{ flex:1, height:4, background:'#0b0d11', borderRadius:2, overflow:'hidden' }}>
                <div style={{ height:'100%', width:`${pct}%`, background:PROTO_COLORS[proto], borderRadius:2, transition:'width .6s ease' }} />
              </div>
              <span style={{ fontSize:9, color:'#6b7280', width:28, textAlign:'right' }}>{pct}%</span>
            </div>
          );
        })}
      </div>

      {/* Attack Console */}
      <div style={S.section}>
        <div style={S.label}>Attack Console</div>

        <div style={S.fieldLabel}>🎯 Target</div>
        <select style={S.select} value={targetId} onChange={e => setTargetId(e.target.value)}>
          {targets.length === 0
            ? <option value="">No other users online</option>
            : targets.map(u => <option key={u.id} value={String(u.id)}>{u.username} — {u.ip}</option>)
          }
        </select>

        <div style={S.fieldLabel}>📡 Protocol</div>
        <div style={{ display:'flex', flexWrap:'wrap', gap:4, marginBottom:10 }}>
          {(currentAtk?.protocols || ALL_PROTOCOLS).map(p => (
            <button key={p} onClick={() => setSelectedProtocol(p)} style={{
              padding:'3px 8px', borderRadius:4, fontSize:10, cursor:'pointer',
              fontFamily:"'JetBrains Mono',monospace", fontWeight:600,
              border:`1px solid ${selectedProtocol===p ? PROTO_COLORS[p] : '#2a2d3a'}`,
              background: selectedProtocol===p ? `${PROTO_COLORS[p]}18` : '#0b0d11',
              color: selectedProtocol===p ? PROTO_COLORS[p] : '#6b7280',
            }}>{p}</button>
          ))}
        </div>

        <div style={S.fieldLabel}>⚔️ Attack Type</div>
        {ATTACKS.map(a => (
          <button key={a.id} onClick={() => setSelectedType(a.id)} style={{
            ...S.atkBtn,
            ...(selectedType===a.id ? { borderColor:'#ff3d57', color:'#ff3d57', background:'rgba(255,61,87,0.06)' } : {})
          }}>
            <div style={{ fontWeight:600, fontSize:11 }}>{a.label}</div>
            <div style={{ fontSize:9, color:'#6b7280', marginTop:1 }}>{a.desc}</div>
          </button>
        ))}

        {myAttack
          ? <button style={S.stopBtn} onClick={onStop}>
              <span style={{ display:'inline-block', width:7, height:7, borderRadius:'50%', background:'#ff3d57', marginRight:6, animation:'blink 1s infinite' }} />
              STOP — {myAttack.type} running
            </button>
          : <button style={{ ...S.launchBtn, opacity: targets.length ? 1 : 0.4 }} onClick={handleLaunch} disabled={!targets.length}>
              ▶ Launch {selectedType}
            </button>
        }
      </div>

      <style>{`@keyframes blink { 0%,100%{opacity:1} 50%{opacity:.15} }`}</style>
    </div>
  );
}

const S = {
  root: { width:220, background:'#13161d', borderRight:'1px solid #2a2d3a', display:'flex', flexDirection:'column', overflowY:'auto', padding:12 },
  victimBanner: { background:'rgba(255,61,87,0.1)', border:'1px solid rgba(255,61,87,0.4)', borderRadius:8, padding:'12px 10px', marginBottom:12, textAlign:'center' },
  attackerBanner: { background:'rgba(255,179,0,0.08)', border:'1px solid rgba(255,179,0,0.3)', borderRadius:8, padding:'8px 10px', marginBottom:12, textAlign:'center' },
  section: { marginBottom:16 },
  label: { fontSize:9, letterSpacing:'1.5px', color:'#6b7280', textTransform:'uppercase', marginBottom:8, paddingBottom:4, borderBottom:'1px solid #2a2d3a' },
  fieldLabel: { fontSize:10, color:'#9ca3af', marginBottom:5, marginTop:6 },
  nodeCard: { background:'#1a1d26', border:'1px solid #2a2d3a', borderRadius:8, padding:'8px 10px', marginBottom:5, transition:'all .2s' },
  select: { width:'100%', padding:'6px 8px', borderRadius:6, border:'1px solid #2a2d3a', background:'#1a1d26', color:'#e2e8f0', fontFamily:"'JetBrains Mono',monospace", fontSize:11, outline:'none', marginBottom:4 },
  atkBtn: { width:'100%', padding:'7px 9px', borderRadius:6, border:'1px solid #2a2d3a', background:'#1a1d26', color:'#e2e8f0', fontFamily:"'JetBrains Mono',monospace", fontSize:11, cursor:'pointer', textAlign:'left', marginBottom:4, transition:'all .15s' },
  launchBtn: { width:'100%', padding:10, borderRadius:8, border:'none', background:'linear-gradient(135deg,#ff3d57,#8a5cff)', color:'#fff', fontFamily:"'Syne',sans-serif", fontWeight:700, fontSize:13, cursor:'pointer', marginTop:8 },
  stopBtn: { width:'100%', padding:10, borderRadius:8, border:'1px solid #ff3d57', background:'rgba(255,61,87,0.08)', color:'#ff3d57', fontFamily:"'Syne',sans-serif", fontWeight:700, fontSize:12, cursor:'pointer', marginTop:8 },
};
