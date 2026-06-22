// pages/Login.jsx — Cyberpunk login screen
import React, { useState } from 'react';
import { useAuth } from '../utils/AuthContext';

const PRESETS = ['alice', 'bob', 'carol', 'dave', 'eve'];

export default function Login() {
  const { login } = useAuth();
  const [username, setUsername] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleLogin = async (name) => {
    const u = name || username;
    if (!u.trim()) return;
    setLoading(true);
    setError('');
    try {
      await login(u.trim().toLowerCase());
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={styles.root}>
      <div style={styles.card}>
        <div style={styles.logo}>IDS<span style={{ color: '#8a5cff' }}>Sim</span></div>
        <div style={styles.subtitle}>Intrusion Detection Simulator</div>
        <div style={styles.hint}>Open multiple tabs with different usernames to simulate a network</div>

        <div style={styles.presetRow}>
          {PRESETS.map(p => (
            <button key={p} style={styles.presetBtn} onClick={() => handleLogin(p)} disabled={loading}>
              {p}
            </button>
          ))}
        </div>

        <div style={styles.divider}><span style={styles.dividerText}>or enter custom username</span></div>

        <input
          style={styles.input}
          placeholder="username"
          value={username}
          onChange={e => setUsername(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && handleLogin()}
          spellCheck={false}
        />

        {error && <div style={styles.error}>{error}</div>}

        <button
          style={{ ...styles.loginBtn, opacity: loading ? 0.6 : 1 }}
          onClick={() => handleLogin()}
          disabled={loading || !username.trim()}
        >
          {loading ? 'Connecting...' : '▶ Connect to Network'}
        </button>
      </div>
    </div>
  );
}

const styles = {
  root: {
    minHeight: '100vh', background: '#0b0d11', display: 'flex',
    alignItems: 'center', justifyContent: 'center', fontFamily: "'JetBrains Mono', monospace",
  },
  card: {
    background: '#13161d', border: '1px solid #2a2d3a', borderRadius: 12,
    padding: '40px 36px', width: 400, textAlign: 'center',
  },
  logo: { fontSize: 32, fontWeight: 700, color: '#00c8ff', fontFamily: "'Syne', sans-serif", marginBottom: 6 },
  subtitle: { fontSize: 12, color: '#6b7280', marginBottom: 8 },
  hint: { fontSize: 11, color: '#4b5563', marginBottom: 24, lineHeight: 1.6, padding: '10px', background: '#1a1d26', borderRadius: 8 },
  presetRow: { display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'center', marginBottom: 20 },
  presetBtn: {
    padding: '6px 12px', borderRadius: 6, border: '1px solid #2a2d3a',
    background: '#1a1d26', color: '#00c8ff', fontFamily: "'JetBrains Mono', monospace",
    fontSize: 11, cursor: 'pointer', transition: 'all .2s',
  },
  divider: { display: 'flex', alignItems: 'center', gap: 10, margin: '0 0 16px' },
  dividerText: { color: '#374151', fontSize: 10, whiteSpace: 'nowrap' },
  input: {
    width: '100%', padding: '10px 14px', borderRadius: 8, border: '1px solid #2a2d3a',
    background: '#1a1d26', color: '#e2e8f0', fontFamily: "'JetBrains Mono', monospace",
    fontSize: 13, outline: 'none', boxSizing: 'border-box', marginBottom: 12,
  },
  error: { color: '#ff3d57', fontSize: 11, marginBottom: 10 },
  loginBtn: {
    width: '100%', padding: '12px', borderRadius: 8, border: 'none',
    background: 'linear-gradient(135deg, #00c8ff, #8a5cff)', color: '#fff',
    fontFamily: "'Syne', sans-serif", fontWeight: 700, fontSize: 14,
    cursor: 'pointer', transition: 'opacity .2s',
  },
};
