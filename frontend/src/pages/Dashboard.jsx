// Dashboard.jsx — Dynamic network map + role banners
import React, { useRef, useEffect } from 'react';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend } from 'recharts';

const PROTO_COLORS = { HTTP:'#00c8ff', TCP:'#8a5cff', UDP:'#00e676', SMTP:'#ffb300', MQTT:'#ff3d57' };

// Generate node positions dynamically in a circle — supports any number of users
function getNodePositions(count, cx=250, cy=95, rx=160, ry=70) {
  return Array.from({ length: count }, (_, i) => {
    const angle = (2 * Math.PI * i / count) - Math.PI / 2;
    return { x: Math.round(cx + rx * Math.cos(angle)), y: Math.round(cy + ry * Math.sin(angle)) };
  });
}

function NetworkCanvas({ users, recentPackets, myAttack, incomingAttack, currentUser }) {
  const ref = useRef(null);

  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    const W = c.width, H = c.height;
    ctx.clearRect(0, 0, W, H);
    if (!users.length) return;

    const positions = getNodePositions(users.length, W/2, H/2, W*0.36, H*0.36);

    // Build ip→index map
    const ipIndex = {};
    users.forEach((u, i) => { ipIndex[u.ip] = i; });

    // Draw edges
    recentPackets.slice(0, 50).forEach(pkt => {
      const si = ipIndex[pkt.src_ip];
      const di = ipIndex[pkt.dst_ip];
      if (si === undefined || di === undefined) return;
      const s = positions[si], d = positions[di];
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      const mx = (s.x+d.x)/2, my = (s.y+d.y)/2 - 18;
      ctx.quadraticCurveTo(mx, my, d.x, d.y);
      ctx.strokeStyle = pkt.attack_tag ? 'rgba(255,61,87,0.55)' : 'rgba(0,200,255,0.14)';
      ctx.lineWidth   = pkt.attack_tag ? 2.5 : 1;
      ctx.stroke();
    });

    // Draw nodes
    users.forEach((u, i) => {
      const { x, y } = positions[i];
      const isMe       = u.username === currentUser?.username;
      const isTarget   = myAttack?.dst === u.username;
      const isAttacker = incomingAttack?.src === u.username;

      // Outer glow
      if (isTarget || isAttacker) {
        ctx.beginPath();
        ctx.arc(x, y, 24, 0, Math.PI*2);
        ctx.strokeStyle = isAttacker ? 'rgba(255,61,87,0.35)' : 'rgba(255,179,0,0.35)';
        ctx.lineWidth = 6;
        ctx.stroke();
      }

      // Node circle
      ctx.beginPath();
      ctx.arc(x, y, 17, 0, Math.PI*2);
      ctx.fillStyle = isAttacker ? 'rgba(255,61,87,0.14)' : isTarget ? 'rgba(255,179,0,0.10)' : 'rgba(26,29,38,0.95)';
      ctx.fill();
      ctx.strokeStyle = isAttacker ? '#ff3d57' : isTarget ? '#ffb300' : isMe ? '#8a5cff' : '#00c8ff';
      ctx.lineWidth = (isTarget || isAttacker) ? 2.5 : 1.5;
      ctx.stroke();

      // Label inside
      const initials = u.username.slice(0, 2).toUpperCase();
      ctx.font = 'bold 9px JetBrains Mono';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = isAttacker ? '#ff3d57' : isTarget ? '#ffb300' : '#00c8ff';
      ctx.fillText(initials, x, y);

      // Username below
      ctx.font = '8px JetBrains Mono';
      ctx.fillStyle = isMe ? '#8a5cff' : '#9ca3af';
      ctx.fillText(u.username, x, y + 26);

      // IP below name
      ctx.fillStyle = '#4b5563';
      ctx.font = '7px JetBrains Mono';
      ctx.fillText(u.ip, x, y + 36);
    });
  }, [users, recentPackets, myAttack, incomingAttack, currentUser]);

  return <canvas ref={ref} width={500} height={210} style={{ width:'100%', height:210 }} />;
}

export default function Dashboard({
  packets, alerts, users, ppsHistory, protoStats,
  myAttack, incomingAttack, totalPackets, totalAlerts, attackCount, currentUser
}) {
  const ppsData   = ppsHistory.map((v,i) => ({ t:i, pps:v }));
  const protoData = Object.entries(protoStats).filter(([,v])=>v>0).map(([name,value]) => ({ name, value }));
  const underAttack = !!incomingAttack;
  const attacking   = !!myAttack;

  return (
    <div style={S.root}>
      {underAttack && (
        <div style={{ ...S.banner, borderColor:'#ff3d57', background:'rgba(255,61,87,0.07)', color:'#ff3d57' }}>
          🚨 <strong>YOU ARE UNDER ATTACK</strong> — {incomingAttack.type} from <strong>{incomingAttack.src}</strong>
          {incomingAttack.protocol && ` via ${incomingAttack.protocol}`}
          <span style={{ marginLeft:12, fontSize:10, opacity:.7 }}>→ Use the Defense Panel to respond</span>
        </div>
      )}
      {attacking && !underAttack && (
        <div style={{ ...S.banner, borderColor:'#ffb300', background:'rgba(255,179,0,0.06)', color:'#ffb300' }}>
          ⚡ <strong>ATTACKING</strong> — {myAttack.type} → <strong>{myAttack.dst}</strong>
        </div>
      )}

      <div style={S.metricRow}>
        {[
          { label:'Total Packets', value:totalPackets, color:'#00c8ff' },
          { label:'Alerts Fired',  value:totalAlerts,  color:'#ff3d57' },
          { label:'Attacks Run',   value:attackCount,  color:'#ffb300' },
          { label:'Online Nodes',  value:users.filter(u=>u.is_online).length, color:'#00e676' },
        ].map(m => (
          <div key={m.label} style={S.metric}>
            <div style={{ fontSize:22, fontWeight:700, color:m.color }}>{m.value}</div>
            <div style={{ fontSize:9, color:'#6b7280', textTransform:'uppercase', letterSpacing:'1px', marginTop:2 }}>{m.label}</div>
          </div>
        ))}
      </div>

      <div style={S.box}>
        <div style={S.boxTitle}>
          Live Traffic (pps)
          {underAttack && <span style={{ color:'#ff3d57', marginLeft:8 }}>● INCOMING ATTACK</span>}
          {attacking   && <span style={{ color:'#ffb300', marginLeft:8 }}>⚡ OUTGOING</span>}
        </div>
        <ResponsiveContainer width="100%" height={90}>
          <AreaChart data={ppsData} margin={{top:0,right:0,left:-20,bottom:0}}>
            <XAxis dataKey="t" hide />
            <YAxis />
            <Tooltip contentStyle={{ background:'#1a1d26', border:'1px solid #2a2d3a', borderRadius:6, fontSize:10 }} />
            <Area type="monotone" dataKey="pps"
              stroke={underAttack?'#ff3d57':attacking?'#ffb300':'#00c8ff'}
              fill={underAttack?'rgba(255,61,87,0.12)':attacking?'rgba(255,179,0,0.08)':'rgba(0,200,255,0.10)'}
              strokeWidth={2} dot={false} />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:10 }}>
        <div style={S.box}>
          <div style={S.boxTitle}>Protocol Distribution</div>
          <ResponsiveContainer width="100%" height={140}>
            <PieChart>
              <Pie data={protoData} dataKey="value" cx="50%" cy="50%" innerRadius={32} outerRadius={52} paddingAngle={3}>
                {protoData.map(e => <Cell key={e.name} fill={PROTO_COLORS[e.name]||'#6b7280'} />)}
              </Pie>
              <Legend iconSize={8} wrapperStyle={{ fontSize:9 }} />
              <Tooltip contentStyle={{ background:'#1a1d26', border:'1px solid #2a2d3a', borderRadius:6, fontSize:10 }} />
            </PieChart>
          </ResponsiveContainer>
        </div>

        <div style={S.box}>
          <div style={S.boxTitle}>Network Flow Map — {users.length} node{users.length!==1?'s':''}</div>
          <NetworkCanvas users={users} recentPackets={packets.slice(0,50)}
            myAttack={myAttack} incomingAttack={incomingAttack} currentUser={currentUser} />
        </div>
      </div>

      {alerts.length > 0 && (
        <div style={S.box}>
          <div style={S.boxTitle}>My Detection Log</div>
          {alerts.slice(0,5).map((a,i) => {
            const c = a.severity==='HIGH'?'#ff3d57':a.severity==='MEDIUM'||a.severity==='MED'?'#ffb300':'#00e676';
            return (
              <div key={i} style={{ padding:'6px 10px', borderRadius:6, borderLeft:`3px solid ${c}`, background: a.role==='victim'?'rgba(255,61,87,0.05)':'#13161d', marginBottom:5 }}>
                <div style={{ display:'flex', justifyContent:'space-between' }}>
                  <span style={{ fontWeight:600, color:c, fontSize:11 }}>{a.attack_type}</span>
                  <span style={{ fontSize:9, color:'#6b7280' }}>{(a.timestamp||'').slice(11,19)}</span>
                </div>
                <div style={{ fontSize:10, color:'#e2e8f0', marginTop:2 }}>{a.description}</div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

const S = {
  root: { padding:12, display:'flex', flexDirection:'column', gap:10, overflowY:'auto', height:'100%' },
  banner: { padding:'9px 14px', borderRadius:8, border:'1px solid', fontSize:11, lineHeight:1.5 },
  metricRow: { display:'grid', gridTemplateColumns:'repeat(4,1fr)', gap:8 },
  metric: { background:'#1a1d26', border:'1px solid #2a2d3a', borderRadius:8, padding:10 },
  box: { background:'#1a1d26', border:'1px solid #2a2d3a', borderRadius:8, padding:12 },
  boxTitle: { fontSize:10, color:'#6b7280', textTransform:'uppercase', letterSpacing:'1px', marginBottom:10 },
};
