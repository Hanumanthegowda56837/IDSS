// App.jsx — 4-column layout with DefensePanel
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useAuth } from './utils/AuthContext';
import { useSocket } from './hooks/useSocket';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import PacketAnalyzer from './pages/PacketAnalyzer';
import Sidebar from './components/Sidebar';
import AlertsPanel from './components/AlertsPanel';
import DefensePanel from './components/DefensePanel';

const MAX_PACKETS = 1000;
const PPS_HISTORY = 40;

export default function App() {
  const { user, loading, logout } = useAuth();
  const [view, setView] = useState('dashboard');

  const [packets, setPackets]           = useState([]);
  const [alerts, setAlerts]             = useState([]);
  const [users, setUsers]               = useState([]);
  const [myAttack, setMyAttack]         = useState(null);
  const [incomingAttack, setIncoming]   = useState(null);
  const [protoStats, setProtoStats]     = useState({ HTTP:0,TCP:0,UDP:0,SMTP:0,MQTT:0 });
  const [ppsHistory, setPpsHistory]     = useState(Array(PPS_HISTORY).fill(0));
  const [totalPackets, setTotalPackets] = useState(0);
  const [totalAlerts, setTotalAlerts]   = useState(0);
  const [attackCount, setAttackCount]   = useState(0);
  const [socketStatus, setSocketStatus] = useState('disconnected');
  const [toast, setToast]               = useState(null);

  const ppsRef = useRef(0);

  const showToast = useCallback((msg, color='#ff3d57') => {
    setToast({ msg, color });
    setTimeout(() => setToast(null), 5000);
  }, []);

  // Initial data load
  useEffect(() => {
    if (!user) return;
    (async () => {
      try {
        const [pr, ar, ur] = await Promise.all([
          fetch('/api/packets?limit=100', { credentials:'include' }),
          fetch('/api/alerts',            { credentials:'include' }),
          fetch('/api/users',             { credentials:'include' }),
        ]);
        const [pkts, alts, usrs] = await Promise.all([pr.json(), ar.json(), ur.json()]);
        setPackets(Array.isArray(pkts) ? pkts.reverse() : []);
        setAlerts(Array.isArray(alts) ? alts : []);
        setUsers(Array.isArray(usrs) ? usrs : []);
        setTotalPackets(Array.isArray(pkts) ? pkts.length : 0);
        setTotalAlerts(Array.isArray(alts) ? alts.length : 0);
      } catch(e) { console.error('[App] load error:', e); }
    })();

    const t = setInterval(() => {
      setPpsHistory(prev => [...prev.slice(1), ppsRef.current]);
      ppsRef.current = 0;
    }, 1000);
    return () => clearInterval(t);
  }, [user]);

  // Socket handlers
  const onPacket = useCallback((pkt) => {
    ppsRef.current += 1;
    setTotalPackets(n => n+1);
    setPackets(prev => [pkt, ...prev].slice(0, MAX_PACKETS));
    setProtoStats(prev => ({ ...prev, [pkt.protocol]:(prev[pkt.protocol]||0)+1 }));
  }, []);

  const onAlert = useCallback((alert) => {
    setTotalAlerts(n => n+1);
    setAlerts(prev => [alert, ...prev].slice(0, 300));
    if (alert.role === 'victim') showToast(`🚨 ${alert.attack_type} DETECTED — ${alert.description}`, '#ff3d57');
  }, [showToast]);

  const onUsers = useCallback((usrs) => setUsers(Array.isArray(usrs) ? usrs : []), []);

  const onAttackStarted  = useCallback((info) => { setMyAttack(info); setAttackCount(n=>n+1); }, []);
  const onAttackStopped  = useCallback(()      => setMyAttack(null), []);
  const onAttackIncoming = useCallback((info)  => {
    setIncoming(info);
    showToast(`⚡ UNDER ATTACK — ${info.type} from ${info.src}!`, '#ff3d57');
  }, [showToast]);
  const onAttackCleared  = useCallback(()      => setIncoming(null), []);

  // Defense feedback toasts
  const onDefenseBlocked = useCallback((d) => showToast(`🛡 ${d.message}`, '#ff3d57'), [showToast]);
  const onDefenseSuccess = useCallback((d) => showToast(`✅ ${d.message}`, '#00e676'), [showToast]);
  const onHoneypot       = useCallback((d) => showToast(`🍯 ${d.message}`, '#8a5cff'), [showToast]);

  const onConnect    = useCallback(() => setSocketStatus('connected'), []);
  const onDisconnect = useCallback(() => { setSocketStatus('disconnected'); setMyAttack(null); setIncoming(null); }, []);

  const { emit } = useSocket({
    packet:                   onPacket,
    alert:                    onAlert,
    users:                    onUsers,
    'attack:started':         onAttackStarted,
    'attack:stopped':         onAttackStopped,
    'attack:incoming':        onAttackIncoming,
    'attack:cleared':         onAttackCleared,
    'defense:blocked':        onDefenseBlocked,
    'defense:success':        onDefenseSuccess,
    'defense:honeypot_triggered': onHoneypot,
    connect:                  onConnect,
    disconnect:               onDisconnect,
  });

  const handleLaunch = useCallback((type, targetId, protocol) => {
    emit('attack:start', { type, targetId, protocol });
  }, [emit]);

  const handleStop = useCallback(() => {
    emit('attack:stop');
    setMyAttack(null);
  }, [emit]);

  if (loading) return (
    <div style={{ minHeight:'100vh', background:'#0b0d11', display:'flex', alignItems:'center', justifyContent:'center', color:'#6b7280', fontFamily:"'JetBrains Mono',monospace" }}>
      Initializing IDS...
    </div>
  );
  if (!user) return <Login />;

  const curPPS = ppsHistory[ppsHistory.length-1] || 0;
  const statusBar = incomingAttack
    ? { text:`🚨 UNDER ATTACK — ${incomingAttack.type} from ${incomingAttack.src}`, color:'#ff3d57', bg:'rgba(255,61,87,0.08)' }
    : myAttack
    ? { text:`⚡ Attacking ${myAttack.dst} with ${myAttack.type}`, color:'#ffb300', bg:'rgba(255,179,0,0.06)' }
    : { text:'● Normal traffic', color:'#00e676', bg:'transparent' };

  return (
    <div style={{ display:'grid', gridTemplateRows:'52px 1fr', height:'100vh', background:'#0b0d11', fontFamily:"'JetBrains Mono',monospace", overflow:'hidden' }}>

      {/* Global toast */}
      {toast && (
        <div style={{ position:'fixed', top:60, left:'50%', transform:'translateX(-50%)', background:'#13161d', border:`1px solid ${toast.color}`, boxShadow:`0 0 20px ${toast.color}40`, borderRadius:8, padding:'10px 20px', fontSize:12, color:toast.color, zIndex:9999, maxWidth:520, textAlign:'center', lineHeight:1.5, animation:'slideDown .3s ease' }}>
          {toast.msg}
        </div>
      )}

      {/* Topbar */}
      <div style={{ background:'#13161d', borderBottom:`1px solid ${incomingAttack?'#ff3d57':'#2a2d3a'}`, display:'flex', alignItems:'center', padding:'0 16px', gap:12, transition:'border-color .3s' }}>
        <div style={{ fontFamily:"'Syne',sans-serif", fontSize:18, fontWeight:700, color:'#00c8ff' }}>
          IDS<span style={{ color:'#8a5cff' }}>Sim</span>
        </div>

        {/* View tabs */}
        <div style={{ display:'flex', gap:3 }}>
          {[['dashboard','Dashboard'],['analyzer','Packet Analyzer']].map(([v,lbl]) => (
            <button key={v} onClick={()=>setView(v)} style={{ padding:'5px 12px', borderRadius:6, border:'1px solid transparent', cursor:'pointer', fontFamily:"'JetBrains Mono',monospace", fontSize:11, background:view===v?'#1a1d26':'none', borderColor:view===v?'#2a2d3a':'transparent', color:view===v?'#00c8ff':'#6b7280' }}>
              {lbl}
            </button>
          ))}
        </div>

        {/* Status pill */}
        <div style={{ padding:'4px 12px', borderRadius:20, background:statusBar.bg, border:`1px solid ${statusBar.color}30`, fontSize:10, color:statusBar.color, transition:'all .3s' }}>
          {statusBar.text}
        </div>

        {/* Stats + user */}
        <div style={{ marginLeft:'auto', display:'flex', alignItems:'center', gap:10 }}>
          <span style={{ fontSize:10 }}><span style={{ color:'#00c8ff' }}>{curPPS}</span><span style={{ color:'#4b5563' }}> pps</span></span>
          <span style={{ fontSize:10 }}><span style={{ color:'#e2e8f0' }}>{totalPackets}</span><span style={{ color:'#4b5563' }}> pkts</span></span>
          <span style={{ fontSize:10 }}><span style={{ color:'#ff3d57', fontWeight:600 }}>{totalAlerts}</span><span style={{ color:'#4b5563' }}> alerts</span></span>
          <div style={{ width:1, height:18, background:'#2a2d3a' }} />
          <span style={{ fontSize:10, color:'#6b7280' }}>
            <span style={{ color:'#00c8ff' }}>{user.username}</span>
            <span style={{ color:'#4b5563' }}> @ </span>
            <span style={{ color:'#8a5cff' }}>{user.ip}</span>
          </span>
          <span style={{ width:7, height:7, borderRadius:'50%', display:'inline-block', background:socketStatus==='connected'?'#00e676':'#ff3d57', boxShadow:socketStatus==='connected'?'0 0 6px #00e676':'' }} />
          <button onClick={logout} style={{ padding:'4px 10px', borderRadius:5, border:'1px solid #2a2d3a', background:'none', color:'#6b7280', fontFamily:"'JetBrains Mono',monospace", fontSize:10, cursor:'pointer' }}>
            Logout
          </button>
        </div>
      </div>

      {/* 4-column layout: Sidebar | Main | Alerts | Defense */}
      <div style={{ display:'grid', gridTemplateColumns:'210px 1fr 240px 230px', overflow:'hidden' }}>

        <Sidebar user={user} users={users} protoStats={protoStats}
          myAttack={myAttack} incomingAttack={incomingAttack}
          onLaunch={handleLaunch} onStop={handleStop} />

        <div style={{ overflow:'hidden', display:'flex', flexDirection:'column' }}>
          {view === 'dashboard'
            ? <Dashboard packets={packets} alerts={alerts} users={users}
                ppsHistory={ppsHistory} protoStats={protoStats}
                myAttack={myAttack} incomingAttack={incomingAttack}
                totalPackets={totalPackets} totalAlerts={totalAlerts}
                attackCount={attackCount} currentUser={user} />
            : <PacketAnalyzer packets={packets} users={users} currentUser={user} />
          }
        </div>

        <AlertsPanel alerts={alerts} totalAlerts={totalAlerts} currentUser={user} />

        {/* Defense panel — rightmost column */}
        <div style={{ background:'#13161d', borderLeft:'1px solid #2a2d3a', overflow:'hidden', display:'flex', flexDirection:'column' }}>
          <DefensePanel incomingAttack={incomingAttack} currentUser={user} />
        </div>
      </div>

      <style>{`
        @keyframes slideDown { from{opacity:0;transform:translateX(-50%) translateY(-10px)} to{opacity:1;transform:translateX(-50%) translateY(0)} }
        @keyframes blink { 0%,100%{opacity:1} 50%{opacity:.15} }
        ::-webkit-scrollbar{width:4px;height:4px}
        ::-webkit-scrollbar-track{background:#13161d}
        ::-webkit-scrollbar-thumb{background:#2a2d3a;border-radius:2px}
      `}</style>
    </div>
  );
}
