import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { Server } from 'socket.io';
import { RoomManager } from './src/server/roomManager';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export async function createAppServer(port = Number(process.env.PORT) || 3000) {
  const app = express();
  const httpServer = http.createServer(app);
  // Disable Nagle's algorithm so 20ms input & snapshot packets flush immediately
  httpServer.on('connection', (socket) => {
    socket.setNoDelay(true);
  });

  const io = new Server(httpServer, {
    cors: {
      origin: '*',
      methods: ['GET', 'POST'],
    },
    perMessageDeflate: false,
    pingInterval: 5000,
    pingTimeout: 12000,
  });

  const roomManager = new RoomManager();
  roomManager.attachIo(io);

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', activeRooms: roomManager.getRoomCount() });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = fs.existsSync(path.join(__dirname, 'index.html'))
      ? __dirname
      : path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  return { app, httpServer, io, roomManager, port };
}

// Only listen directly when executed as main entry point
const isMain = process.argv[1] && (
  process.argv[1].endsWith('server.ts') ||
  process.argv[1].endsWith('server.js')
);

if (isMain) {
  createAppServer().then(({ httpServer, port }) => {
    httpServer.listen(port, '0.0.0.0', () => {
      console.log(`ROM MIX server listening on http://0.0.0.0:${port}`);
    });
  });
}
