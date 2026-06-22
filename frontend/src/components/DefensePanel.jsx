// DefensePanel.jsx — Full defense control center for the victim
import React, { useState, useEffect, useCallback } from 'react';
import { useSocket } from '../hooks/useSocket';

const ACTIONS = [
  {
    id: 'firewall',
    label: '🔥 Activate Firewall',
    desc: 'Block ALL incoming attacks for 30 seconds',
    color: '#00c8ff',
    duration: '30s',
    event: 'defense:firewall',
    needsTarget: false,
  },
  {
    id: 'rate_limit',
    label: '⏱ Rate Limiter',
    desc: 'Throttle incoming packets for 20 seconds',
    color: '#00e676',
    duration: '20s',
    event: 'defense:rate_limit',
    needsTarget: false,
  },
  {
    id: 'block_ip',
    label: '🚫 Block Attacker IP',
    desc: 'Permanently ban the attacker\'s IP (60s)',
    color: '#ffb300',
    duration: '60s',
    event: 'defense:block_ip',
    needsTarget: true,
  },
  {
    id: 'honeypot',
    label: '🍯 Deploy Honeypot',
    desc: 'Trap attacker in a fake decoy system',
    color: '#8a5cff',
    duration: '45s',
    event: 'defense:honeypot',
    needsTarget: true,
  },
  {
    id: 'trace',
    label: '🔍 Trace Attacker',
    desc: 'Reveal attacker IP and network route',
    color: '#f97316',
    duration: 'instant',
    event: 'defense:trace',
    needsTarget: true,
  },
];

export default function DefensePanel({ incomingAttack, currentUser }) {
  const [defenseState, setDefenseState] = useState({
    firewall: false, rateLimit: false, honeypot: false, blockedIPs: [],
  });
  const [log, setLog]           = useState([]);
  const [traceResult, setTrace] = useState(null);
  const [toasts, setToasts]     = useState([]);
  const [cooldowns, setCooldowns] = useState({});

  const addLog = useCallback((msg, color = '#00c8ff') => {
    const entry = { msg, color, time: new Date().toLocaleTimeString('en-US', { hour12: false }) };
    setLog(prev => [entry, ...prev].slice(0, 40));
  }, []);

  const showToast = useCallback((msg, color) => {
    const id = Date.now();
    setToasts(prev => [...prev, { id, msg, color }]);
    setTimeout(() => setToasts(prev => prev.filter(t => t.id !== id)), 5000);
  }, []);

  const setCooldown = useCallback((id, ms) => {
    setCooldowns(prev => ({ ...prev, [id]: true }));
    setTimeout(() => setCooldowns(prev => ({ ...prev, [id]: false })), ms);
  }, []);

  const { emit } = useSocket({
    'defense:status': (data) => {
      addLog(`[${data.action.toUpperCase()}] ${data.status === 'active' ? '✅ Activated' : data.status === 'expired' ? '⏰ Expired' : data.status}${data.duration ? ` (${data.duration}s)` : ''}`, data.status === 'active' ? '#00e676' : '#6b7280');
    },
    'defense:update': (state) => {
      setDefenseState(state);
    },
    'defense:blocked': (data) => {
      showToast(`🛡 ${data.message}`, '#ff3d57');
      addLog(`🛡 ${data.message}`, '#ff3d57');
    },
    'defense:success': (data) => {
      showToast(`✅ ${data.message}`, '#00e676');
      addLog(`✅ ${data.message}`, '#00e676');
    },
    'defense:honeypot_triggered': (data) => {
      showToast(`🍯 ${data.message}`, '#8a5cff');
      addLog(`🍯 ${data.message}`, '#8a5cff');
    },
    'defense:trace_result': (result) => {
      setTrace(result);
      addLog(`🔍 Trace complete: ${result.attacker} @ ${result.ip}`, '#f97316');
    },
  });

  const handleAction = useCallback((action) => {
    if (cooldowns[action.id]) return;
    const payload = action.needsTarget && incomingAttack
      ? { attackerUsername: incomingAttack.src }
      : {};
    emit(action.event, payload);
    addLog(`▶ Deploying ${action.label.replace(/^[^ ]+ /,'')}...`, action.color);
    setCooldown(action.id, 3000);
  }, [emit, incomingAttack, cooldowns, addLog, setCooldown]);

  const attacker = incomingAttack?.src;

  return (
    <div style={S.root}>
      {/* Toasts */}
      {toasts.map(t => (
        <div key={t.id} style={{ ...S.toast, borderColor: t.color, color: t.color }}>
          {t.msg}
        </div>
      ))}

      {/* Header */}
      <div style={S.header}>
        <div style={{ fontWeight:700, color:'#e2e8f0', fontSize:13 }}>🛡 Defense Center</div>
        <div style={{ fontSize:9, color:'#6b7280', marginTop:2 }}>Active countermeasures</div>
      </div>

      {/* Active defense indicators */}
      <div style={S.indicators}>
        {[
          { label:'FIREWALL',    active: defenseState.firewall,   color:'#00c8ff' },
          { label:'RATE LIMIT',  active: defenseState.rateLimit,  color:'#00e676' },
          { label:'HONEYPOT',    active: defenseState.honeypot,   color:'#8a5cff' },
          { label:'IP BLOCKS',   active: defenseState.blockedIPs?.length > 0, color:'#ffb300', count: defenseState.blockedIPs?.length },
        ].map(ind => (
          <div key={ind.label} style={{
            ...S.indicator,
            borderColor: ind.active ? ind.color : '#2a2d3a',
            background: ind.active ? `${ind.color}10` : '#0b0d11',
          }}>
            <span style={{ width:5, height:5, borderRadius:'50%', background: ind.active ? ind.color : '#374151', display:'inline-block', marginRight:4, boxShadow: ind.active ? `0 0 5px ${ind.color}` : '' }} />
            <span style={{ color: ind.active ? ind.color : '#4b5563', fontSize:8, fontWeight:600 }}>
              {ind.label}{ind.count ? ` (${ind.count})` : ''}
            </span>
          </div>
        ))}
      </div>

      {/* Attack status */}
      {incomingAttack ? (
        <div style={S.attackAlert}>
          <div style={{ color:'#ff3d57', fontWeight:700, fontSize:11, marginBottom:4 }}>🚨 Under Attack</div>
          <div style={{ fontSize:10, color:'#fca5a5' }}>
            <strong>{attacker}</strong> is running <strong>{incomingAttack.type}</strong>
            {incomingAttack.protocol && ` via ${incomingAttack.protocol}`}
          </div>
        </div>
      ) : (
        <div style={S.safeAlert}>
          <div style={{ color:'#00e676', fontSize:10 }}>✅ No active incoming attacks</div>
          <div style={{ color:'#6b7280', fontSize:9, marginTop:2 }}>Defenses can be pre-activated</div>
        </div>
      )}

      {/* Defense action buttons */}
      <div style={S.sectionLabel}>Countermeasures</div>
      <div style={S.actions}>
        {ACTIONS.map(action => {
          const needsAndMissing = action.needsTarget && !incomingAttack;
          const onCooldown      = cooldowns[action.id];
          const isActive        = (action.id === 'firewall' && defenseState.firewall) ||
                                   (action.id === 'rate_limit' && defenseState.rateLimit) ||
                                   (action.id === 'honeypot' && defenseState.honeypot);
          const disabled = onCooldown || isActive;
          return (
            <button
              key={action.id}
              onClick={() => handleAction(action)}
              disabled={disabled}
              title={needsAndMissing ? 'Only available when under attack' : action.desc}
              style={{
                ...S.actionBtn,
                borderColor: isActive ? action.color : needsAndMissing ? '#2a2d3a' : '#2a2d3a',
                background:  isActive ? `${action.color}12` : '#0b0d11',
                opacity: disabled ? 0.5 : needsAndMissing ? 0.45 : 1,
                cursor: disabled || needsAndMissing ? 'not-allowed' : 'pointer',
              }}
            >
              <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center' }}>
                <span style={{ fontWeight:600, color: isActive ? action.color : needsAndMissing ? '#4b5563' : '#e2e8f0', fontSize:11 }}>
                  {action.label}
                  {isActive && <span style={{ fontSize:8, marginLeft:6, color:action.color }}>ACTIVE</span>}
                </span>
                <span style={{ fontSize:8, color:'#6b7280', background:'#1a1d26', padding:'1px 5px', borderRadius:3 }}>
                  {action.duration}
                </span>
              </div>
              <div style={{ fontSize:9, color:'#6b7280', marginTop:2 }}>
                {needsAndMissing ? '⚠ Requires active incoming attack' : action.desc}
              </div>
              {onCooldown && <div style={{ fontSize:8, color:action.color, marginTop:2 }}>Deploying...</div>}
            </button>
          );
        })}
      </div>

      {/* Trace result */}
      {traceResult && (
        <>
          <div style={S.sectionLabel}>Trace Result</div>
          <div style={{ background:'#0b0d11', border:'1px solid rgba(249,115,22,0.3)', borderRadius:8, padding:10, margin:'0 0 10px' }}>
            <div style={{ fontSize:10, color:'#f97316', fontWeight:600, marginBottom:6 }}>🔍 Attacker Identified</div>
            {[
              ['Username', traceResult.attacker],
              ['IP Address', traceResult.ip],
              ['Location', traceResult.location],
              ['Timestamp', (traceResult.timestamp||'').slice(11,19)],
            ].map(([k,v]) => (
              <div key={k} style={{ display:'flex', gap:8, fontSize:10, marginBottom:3 }}>
                <span style={{ color:'#6b7280', width:70 }}>{k}:</span>
                <span style={{ color:'#f97316', fontFamily:"'JetBrains Mono',monospace" }}>{v}</span>
              </div>
            ))}
            <div style={{ marginTop:6, fontSize:9, color:'#6b7280' }}>Route: {traceResult.hops?.join(' → ')}</div>
            <button onClick={() => setTrace(null)} style={{ marginTop:6, fontSize:9, color:'#6b7280', background:'none', border:'none', cursor:'pointer', padding:0 }}>✕ dismiss</button>
          </div>
        </>
      )}

      {/* Defense log */}
      <div style={S.sectionLabel}>Defense Log</div>
      <div style={S.logScroll}>
        {log.length === 0 && (
          <div style={{ color:'#4b5563', fontSize:10, textAlign:'center', padding:'12px 0' }}>
            No actions yet
          </div>
        )}
        {log.map((e, i) => (
          <div key={i} style={{ display:'flex', gap:8, padding:'3px 0', borderBottom:'1px solid rgba(42,45,58,0.3)', fontSize:10 }}>
            <span style={{ color:'#4b5563', flexShrink:0 }}>{e.time}</span>
            <span style={{ color: e.color }}>{e.msg}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

const S = {
  root: { display:'flex', flexDirection:'column', height:'100%', overflow:'hidden', fontFamily:"'JetBrains Mono',monospace", position:'relative' },
  toast: { position:'absolute', top:8, left:8, right:8, background:'#13161d', border:'1px solid', borderRadius:6, padding:'8px 10px', fontSize:10, zIndex:100, lineHeight:1.5 },
  header: { padding:'12px 12px 8px', borderBottom:'1px solid #2a2d3a' },
  indicators: { display:'grid', gridTemplateColumns:'1fr 1fr', gap:5, padding:'8px 12px' },
  indicator: { display:'flex', alignItems:'center', padding:'4px 7px', borderRadius:5, border:'1px solid', transition:'all .3s' },
  attackAlert: { margin:'0 12px 8px', padding:'10px 12px', background:'rgba(255,61,87,0.08)', border:'1px solid rgba(255,61,87,0.3)', borderRadius:8 },
  safeAlert:   { margin:'0 12px 8px', padding:'8px 12px', background:'rgba(0,230,118,0.05)', border:'1px solid rgba(0,230,118,0.15)', borderRadius:8 },
  sectionLabel: { fontSize:9, color:'#6b7280', textTransform:'uppercase', letterSpacing:'1.5px', padding:'6px 12px 4px', borderBottom:'1px solid #2a2d3a', borderTop:'1px solid #2a2d3a' },
  actions: { padding:'8px 12px', display:'flex', flexDirection:'column', gap:6, overflowY:'auto', maxHeight:280 },
  actionBtn: { width:'100%', padding:'8px 10px', borderRadius:7, border:'1px solid', background:'#0b0d11', textAlign:'left', transition:'all .15s', fontFamily:"'JetBrains Mono',monospace" },
  logScroll: { flex:1, overflowY:'auto', padding:'6px 12px' },
};
