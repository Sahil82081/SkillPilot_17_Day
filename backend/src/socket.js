import jwt from 'jsonwebtoken';
import { Server } from 'socket.io';
import { config } from './config.js';

let io = null;

export const SOCKET_EVENTS = {
  TODO_CREATED: 'todo:created',
  TODO_DELETED: 'todo:deleted',
};

function extractSocketToken(socket) {
  const authToken = socket.handshake.auth?.token;
  if (typeof authToken === 'string' && authToken.trim()) {
    return authToken.replace(/^Bearer\s+/i, '').trim();
  }

  const authHeader = socket.handshake.headers?.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }

  return '';
}

export function initSocket(httpServer) {
  const allowedOrigins = config.corsOrigin.split(',').map((origin) => origin.trim());

  io = new Server(httpServer, {
    cors: {
      origin: allowedOrigins,
      methods: ['GET', 'POST', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
    },
  });

  // Authenticate WebSocket connections using the same JWT secret as REST routes
  io.use((socket, next) => {
    const token = extractSocketToken(socket);
    if (!token) {
      return next(new Error('Authentication error: token missing.'));
    }

    try {
      const payload = jwt.verify(token, config.jwtSecret);
      socket.user = payload;
      return next();
    } catch {
      return next(new Error('Authentication error: invalid or expired token.'));
    }
  });

  io.on('connection', (socket) => {
    const username = socket.user?.username || 'unknown';
    console.log(`[socket.io] Client connected: ${socket.id} (${username})`);

    socket.on('disconnect', (reason) => {
      console.log(`[socket.io] Client disconnected: ${socket.id} (${reason})`);
    });
  });

  return io;
}

export function getIO() {
  return io;
}

export function emitTodoCreated(todo) {
  if (!io) return;
  io.emit(SOCKET_EVENTS.TODO_CREATED, { todo });
}

export function emitTodoDeleted(id) {
  if (!io) return;
  io.emit(SOCKET_EVENTS.TODO_DELETED, { id });
}
