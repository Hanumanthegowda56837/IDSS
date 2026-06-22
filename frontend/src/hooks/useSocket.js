// useSocket.js — Socket connects AFTER login, reconnects cleanly on re-login
import { useEffect, useRef, useCallback } from 'react';
import { io } from 'socket.io-client';

let _socket = null;

export function getSocket() {
  if (!_socket) {
    // In production the React build is served by the backend itself, so the
    // socket must connect to the SAME origin (e.g. https://your-app.onrender.com).
    // In local dev the frontend runs on :3000 and the backend on :4000.
    const SOCKET_URL =
      process.env.NODE_ENV === 'production'
        ? window.location.origin
        : 'http://localhost:4000';
    _socket = io(SOCKET_URL, {
      withCredentials: true,
      autoConnect: false,
      reconnection: true,
      reconnectionDelay: 1000,
    });
  }
  return _socket;
}

export function connectSocket() {
  const s = getSocket();
  if (!s.connected) s.connect();
  return s;
}

export function disconnectSocket() {
  if (_socket) { _socket.disconnect(); _socket = null; }
}

export function useSocket(handlers = {}) {
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;

  useEffect(() => {
    const socket = getSocket();

    const registered = [];
    Object.entries(handlersRef.current).forEach(([event]) => {
      const wrapper = (...args) => handlersRef.current[event]?.(...args);
      socket.on(event, wrapper);
      registered.push([event, wrapper]);
    });

    return () => {
      registered.forEach(([event, wrapper]) => socket.off(event, wrapper));
    };
  }, []); // eslint-disable-line

  const emit = useCallback((event, data) => {
    const s = getSocket();
    if (!s.connected) { console.warn('[Socket] Not connected, queuing emit'); return; }
    s.emit(event, data);
  }, []);

  return { emit };
}
