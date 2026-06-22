// PacketAnalyzer.jsx — Highlights MY packets (sent/received) vs others
import React, { useState, useMemo } from 'react';

const PROTO_COLORS = { HTTP:'#00c8ff', TCP:'#8a5cff', UDP:'#00e676', SMTP:'#ffb300', MQTT:'#ff3d57', ICMP:'#f97316' };
const ATK_COLORS   = { DDoS:'#ff3d57', DoS:'#ff3d57', MITM:'#ff3d57', SQLi:'#ff3d57', EmailSpoof:'#ffb300' };

export default function PacketAnalyzer({ packets, users, currentUser }) {
  const [filter, setFilter]         = useState('');
  const [malOnly, setMalOnly]       = useState(false);
  const [myOnly, setMyOnly]         = useState(false);
  const [selected, setSelected]     = useState(null);

  const userColorMap = useMemo(() => {
    const map = {};
    const colors = ['#00c8ff','#8a5cff','#00e676','#ffb300','#ff3d57'];
    users.forEach((u,i) => { map[u.ip] = colors[i % colors.length]; });
    return map;
  }, [users]);

  const myIP = currentUser?.ip;

  const filtered = useMemo(() => {
    let r = packets;
    if (malOnly) r = r.filter(p => p.attack_tag);
    if (myOnly)  r = r.filter(p => p.src_ip === myIP || p.dst_ip === myIP);
    if (filter.trim()) {
      const q = filter.trim().toLowerCase();
      r = r.filter(p =>
        (p.src_ip||'').includes(q)||(p.dst_ip||'').includes(q)||
        (p.protocol||'').toLowerCase().includes(q)||
        (p.attack_tag||'').toLowerCase().includes(q)||
        (p.payload||'').toLowerCase().includes(q)||
        (p.src_user||'').includes(q)||(p.dst_user||'').includes(q)
      );
    }
    return r.slice(0,300);
  }, [packets, filter, malOnly, myOnly, myIP]);

  return (
    <div style={S.root}>
      {/* Filter bar */}
      <div style={S.filterBar}>
        <input style={S.input} placeholder="Filter by ip, protocol, attack_tag, payload, username..."
          value={filter} onChange={e=>setFilter(e.target.value)} spellCheck={false} />
        <button style={{...S.chip, ...(myOnly  ? S.chipBlue : {})}} onClick={()=>setMyOnly(v=>!v)}>👤 My Packets</button>
        <button style={{...S.chip, ...(malOnly ? S.chipRed  : {})}} onClick={()=>setMalOnly(v=>!v)}>⚠ Malicious</button>
        <span style={{ fontSize:10, color:'#6b7280', whiteSpace:'nowrap' }}>{filtered.length}/{packets.length}</span>
      </div>

      {/* Packet table */}
      <div style={{ flex:1, overflowY:'auto' }}>
        <table style={S.table}>
          <thead>
            <tr>{['No','Time','Source','Destination','Protocol','Len','Info'].map(h=>(
              <th key={h} style={S.th}>{h}</th>
            ))}</tr>
          </thead>
          <tbody>
            {filtered.length===0 && (
              <tr><td colSpan={7} style={{ textAlign:'center', padding:20, color:'#6b7280' }}>No packets match</td></tr>
            )}
            {filtered.map((pkt,i) => {
              const isMe  = pkt.src_ip===myIP || pkt.dst_ip===myIP;
              const isMal = !!pkt.attack_tag;
              const isSel = selected?.id === pkt.id;
              return (
                <tr key={pkt.id||i} onClick={()=>setSelected(pkt)} style={{
                  cursor:'pointer',
                  background: isSel ? 'rgba(0,200,255,0.08)' : isMal ? 'rgba(255,61,87,0.05)' : isMe ? 'rgba(138,92,255,0.04)' : 'transparent',
                  outline: isSel ? '1px solid rgba(0,200,255,0.2)' : 'none',
                }}>
                  <td style={{...S.td,color:'#6b7280'}}>{i+1}</td>
                  <td style={S.td}>{(pkt.timestamp||'').slice(11,19)}</td>
                  <td style={{...S.td,color:userColorMap[pkt.src_ip]||'#e2e8f0'}}>
                    {pkt.src_ip}{pkt.src_ip===myIP && <span style={{ color:'#8a5cff',marginLeft:4 }}>(you)</span>}
                  </td>
                  <td style={{...S.td,color:userColorMap[pkt.dst_ip]||'#e2e8f0'}}>
                    {pkt.dst_ip}{pkt.dst_ip===myIP && <span style={{ color:'#8a5cff',marginLeft:4 }}>(you)</span>}
                  </td>
                  <td style={S.td}>
                    <span style={{ padding:'1px 5px', borderRadius:3, fontSize:9, fontWeight:600, color:PROTO_COLORS[pkt.protocol]||'#6b7280', background:`${PROTO_COLORS[pkt.protocol]||'#6b7280'}18` }}>
                      {pkt.protocol}
                    </span>
                  </td>
                  <td style={{...S.td,color:'#6b7280'}}>{pkt.length}B</td>
                  <td style={{...S.td,color:isMal?ATK_COLORS[pkt.attack_tag]:'#9ca3af',maxWidth:180,overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>
                    {pkt.attack_tag?`[${pkt.attack_tag}] `:''}{(pkt.payload||'').slice(0,55)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Detail panel */}
      {selected && (
        <div style={S.detail}>
          <div style={{ fontSize:10, color:'#6b7280', textTransform:'uppercase', letterSpacing:'1px', marginBottom:8, fontWeight:600 }}>
            Packet Detail
            {selected.attack_tag && <span style={{ color:ATK_COLORS[selected.attack_tag], marginLeft:10 }}>● {selected.attack_tag}</span>}
          </div>
          <div style={{ display:'grid', gridTemplateColumns:'repeat(2,1fr)', gap:'2px 16px', marginBottom:10 }}>
            {[
              ['Time',      (selected.timestamp||'').slice(0,19).replace('T',' ')],
              ['Source IP', selected.src_ip,   userColorMap[selected.src_ip]],
              ['Src User',  selected.src_user||'—'],
              ['Dest IP',   selected.dst_ip,   userColorMap[selected.dst_ip]],
              ['Dst User',  selected.dst_user||'—'],
              ['Protocol',  selected.protocol, PROTO_COLORS[selected.protocol]],
              ['Length',    selected.length+'B'],
              ['Attack',    selected.attack_tag||'None', selected.attack_tag?ATK_COLORS[selected.attack_tag]:'#6b7280'],
            ].map(([k,v,c])=>(
              <div key={k} style={{ display:'grid', gridTemplateColumns:'90px 1fr', gap:4, padding:'3px 0', borderBottom:'1px solid rgba(42,45,58,0.4)', fontSize:11 }}>
                <span style={{ color:'#6b7280' }}>{k}</span>
                <span style={{ color:c||'#e2e8f0', wordBreak:'break-all' }}>{v}</span>
              </div>
            ))}
          </div>

          <div style={{ fontSize:9, color:'#6b7280', textTransform:'uppercase', letterSpacing:'1px', marginBottom:4 }}>Payload</div>
          <pre style={{ fontSize:10, lineHeight:1.6, background:'#0b0d11', borderRadius:6, padding:'8px 10px', margin:0, whiteSpace:'pre-wrap', wordBreak:'break-all', border:'1px solid rgba(255,61,87,0.15)', fontFamily:"'JetBrains Mono',monospace", color:selected.attack_tag?'#ff3d57':'#e2e8f0' }}>
            {selected.payload}
          </pre>

          {selected.attack_tag==='MITM' && selected.original_payload && (
            <>
              <div style={{ fontSize:9, color:'#00e676', textTransform:'uppercase', letterSpacing:'1px', margin:'8px 0 4px' }}>Original Payload (before interception)</div>
              <pre style={{ fontSize:10, lineHeight:1.6, background:'#0b0d11', borderRadius:6, padding:'8px 10px', margin:0, whiteSpace:'pre-wrap', wordBreak:'break-all', border:'1px solid rgba(0,230,118,0.15)', fontFamily:"'JetBrains Mono',monospace", color:'#00e676' }}>
                {selected.original_payload}
              </pre>
            </>
          )}
        </div>
      )}
    </div>
  );
}

const S = {
  root: { display:'flex', flexDirection:'column', height:'100%', overflow:'hidden' },
  filterBar: { display:'flex', alignItems:'center', gap:7, padding:'8px 12px', background:'#13161d', borderBottom:'1px solid #2a2d3a', flexShrink:0 },
  input: { flex:1, padding:'5px 10px', borderRadius:6, border:'1px solid #2a2d3a', background:'#1a1d26', color:'#e2e8f0', fontFamily:"'JetBrains Mono',monospace", fontSize:11, outline:'none' },
  chip: { padding:'4px 10px', borderRadius:5, border:'1px solid #2a2d3a', background:'none', color:'#6b7280', fontFamily:"'JetBrains Mono',monospace", fontSize:10, cursor:'pointer', whiteSpace:'nowrap' },
  chipRed:  { background:'rgba(255,61,87,0.1)',  borderColor:'#ff3d57', color:'#ff3d57' },
  chipBlue: { background:'rgba(138,92,255,0.1)', borderColor:'#8a5cff', color:'#8a5cff' },
  table: { width:'100%', borderCollapse:'collapse', fontFamily:"'JetBrains Mono',monospace", fontSize:10 },
  th: { textAlign:'left', padding:'5px 8px', color:'#6b7280', fontWeight:500, borderBottom:'1px solid #2a2d3a', position:'sticky', top:0, background:'#13161d', zIndex:1 },
  td: { padding:'4px 8px', borderBottom:'1px solid rgba(42,45,58,0.4)', fontFamily:"'JetBrains Mono',monospace" },
  detail: { borderTop:'1px solid #2a2d3a', padding:12, background:'#13161d', maxHeight:260, overflowY:'auto', flexShrink:0 },
};
