import http from 'node:http';
import app from './app.js';
import { config } from './config.js';
import { connectDB } from './db.js';
import { initSocket } from './socket.js';

async function start() {
  try {
    await connectDB(config.mongoUri);
    console.log(`Connected to MongoDB at ${config.mongoUri}`);

    const httpServer = http.createServer(app);
    initSocket(httpServer);

    httpServer.listen(config.port, () => {
      console.log(`SkillPilot Day 17 API + Socket.IO running at http://localhost:${config.port}`);
      console.log(`Demo login user: ${config.staticUser.username}`);
    });
  } catch (err) {
    console.error('[server] Failed to start server:', err);
    process.exit(1);
  }
}

start();
