// AlertsPanel.jsx — Role-aware: victim sees MY alerts, attacker sees "detected" label
import React from 'react';

const SEV_COLOR = s => {
  const v = (s||'').toUpperCase();
  if (v==='HIGH') return '#ff3d57';
  if (v==='MEDIUM'||v==='MED') return '#ffb300';
  return '#00e676';
};
const ATK_ICON = { DDoS:'⚡', DoS:'🌊', MITM:'👤', SQLi:'💉', EmailSpoof:'📧' };

export default function AlertsPanel({ alerts, totalAlerts, currentUser }) {
  const myAlerts     = alerts.filter(a => a.role === 'victim');
  const senderAlerts = alerts.filter(a => a.role === 'attacker');
  const high   = alerts.filter(a => (a.severity||'').toUpperCase()==='HIGH').length;
  const medium = alerts.filter(a => ['MEDIUM','MED'].includes((a.severity||'').toUpperCase())).length;
  const low    = alerts.filter(a => (a.severity||'').toUpperCase()==='LOW').length;

  return (
    <div style={S.root}>

      {/* Stats header */}
      <div style={S.header}>
        <div>
          <div style={{ fontSize:26, fontWeight:700, color:'#ff3d57' }}>{totalAlerts}</div>
          <div style={{ fontSize:9, color:'#6b7280', textTransform:'uppercase', letterSpacing:'1px' }}>Alerts</div>
        </div>
        <div style={{ display:'flex', flexDirection:'column', gap:4 }}>
          {[['HIGH',high,'#ff3d57'],['MED',medium,'#ffb300'],['LOW',low,'#00e676']].map(([l,c,col])=>(
            <div key={l} style={{ display:'flex', alignItems:'center', gap:6, fontSize:10 }}>
              <span style={{ width:6,height:6,borderRadius:'50%',background:col,display:'inline-block' }}/>
              <span style={{ color:'#6b7280', width:32 }}>{l}</span>
              <span style={{ color:col, fontWeight:700 }}>{c}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Role label */}
      {myAlerts.length > 0 && (
        <div style={{ padding:'6px 12px', background:'rgba(255,61,87,0.08)', borderBottom:'1px solid rgba(255,61,87,0.2)', fontSize:10, color:'#ff3d57', fontWeight:600 }}>
          🚨 {myAlerts.length} alert{myAlerts.length!==1?'s':''} targeting YOU ({currentUser?.username})
        </div>
      )}
      {senderAlerts.length > 0 && myAlerts.length === 0 && (
        <div style={{ padding:'6px 12px', background:'rgba(255,179,0,0.06)', borderBottom:'1px solid rgba(255,179,0,0.15)', fontSize:10, color:'#ffb300' }}>
          ⚡ IDS detected your attack
        </div>
      )}

      <div style={S.sectionLabel}>Detection Feed</div>

      <div style={S.scroll}>
        {alerts.length === 0 && (
          <div style={{ textAlign:'center', padding:'28px 12px', color:'#4b5563', fontSize:11, lineHeight:1.8 }}>
            No alerts yet.<br/>
            Alerts appear here<br/>when you are attacked<br/>or when you attack others.
          </div>
        )}
        {alerts.map((a, i) => {
          const color = SEV_COLOR(a.severity);
          const isVictim   = a.role === 'victim';
          const isAttacker = a.role === 'attacker';
          return (
            <div key={i} style={{
              ...S.card,
              borderLeftColor: color,
              background: isVictim ? 'rgba(255,61,87,0.05)' : isAttacker ? 'rgba(255,179,0,0.03)' : '#0b0d11',
              opacity: isAttacker ? 0.75 : 1,
            }}>
              <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:3 }}>
                <span style={{ fontWeight:700, color, fontSize:11 }}>
                  {ATK_ICON[a.attack_type]||'⚠'} {a.attack_type}
                </span>
                <div style={{ display:'flex', gap:5, alignItems:'center' }}>
                  {isVictim   && <span style={{ fontSize:8, background:'rgba(255,61,87,0.15)', color:'#ff3d57', padding:'1px 5px', borderRadius:3, fontWeight:600 }}>YOU</span>}
                  {isAttacker && <span style={{ fontSize:8, background:'rgba(255,179,0,0.12)', color:'#ffb300', padding:'1px 5px', borderRadius:3 }}>SENT</span>}
                  <span style={{ fontSize:9, color:'#6b7280' }}>{(a.timestamp||'').slice(11,19)}</span>
                </div>
              </div>
              <div style={{ fontSize:10, color:'#d1d5db', lineHeight:1.5 }}>{a.description}</div>
              <div style={{ fontSize:9, color:'#6b7280', marginTop:4, display:'flex', gap:8 }}>
                <span>conf: <span style={{ color }}>{Math.round((a.confidence||0)*100)}%</span></span>
                <span>{a.src_user} → {a.dst_user}</span>
              </div>
              <div style={{ marginTop:4 }}>
                <span style={{ fontSize:9, fontWeight:600, padding:'1px 5px', borderRadius:3, background:`${color}20`, color }}>{a.severity}</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

const S = {
  root: { width:260, background:'#13161d', borderLeft:'1px solid #2a2d3a', display:'flex', flexDirection:'column', overflow:'hidden', fontFamily:"'JetBrains Mono',monospace" },
  header: { padding:12, borderBottom:'1px solid #2a2d3a', display:'flex', justifyContent:'space-between', alignItems:'flex-start' },
  sectionLabel: { fontSize:9, color:'#6b7280', textTransform:'uppercase', letterSpacing:'1.5px', padding:'8px 12px 6px', borderBottom:'1px solid #2a2d3a' },
  scroll: { flex:1, overflowY:'auto', padding:8 },
  card: { background:'#0b0d11', borderRadius:6, borderLeft:'3px solid #6b7280', padding:'8px 10px', marginBottom:7, transition:'all .2s' },
};
