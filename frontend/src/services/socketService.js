import { io } from 'socket.io-client';
import { API_BASE_URL } from './todoApi';

const SOCKET_URL = (process.env.REACT_APP_SOCKET_URL || API_BASE_URL).replace(/\/+$/, '');

export const SOCKET_EVENTS = {
  TODO_CREATED: 'todo:created',
  TODO_DELETED: 'todo:deleted',
};

let socketInstance = null;

export function connectSocket(token) {
  if (!token) {
    return null;
  }

  if (socketInstance) {
    socketInstance.auth = { token };
    if (!socketInstance.connected) {
      socketInstance.connect();
    }
    return socketInstance;
  }

  socketInstance = io(SOCKET_URL, {
    auth: { token },
    transports: ['websocket', 'polling'],
    autoConnect: true,
    reconnection: true,
    reconnectionAttempts: 5,
    reconnectionDelay: 1000,
  });

  return socketInstance;
}

export function disconnectSocket() {
  if (socketInstance) {
    socketInstance.removeAllListeners();
    socketInstance.disconnect();
    socketInstance = null;
  }
}

export function getSocket() {
  return socketInstance;
}
