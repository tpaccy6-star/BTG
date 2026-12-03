import { io } from 'socket.io-client';

let socketInstance = null;

function resolveSocketUrl() {
  if (typeof window === 'undefined') return 'http://localhost:5000';
  return window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
    ? 'http://localhost:5000'
    : window.location.origin;
}

export function getSocketClient() {
  if (socketInstance) {
    if (!socketInstance.connected && localStorage.getItem('token')) {
      socketInstance.connect();
    }
    return socketInstance;
  }

  socketInstance = io(resolveSocketUrl(), {
    auth: (cb) => {
      cb({ token: localStorage.getItem('token') || '' });
    },
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 5000
  });

  return socketInstance;
}

export function resetSocketClient() {
  if (socketInstance) {
    socketInstance.disconnect();
    socketInstance = null;
  }
}
