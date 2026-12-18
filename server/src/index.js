import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { Server as SocketIOServer } from 'socket.io';
import jwt from 'jsonwebtoken';

import { db } from './db.js';
import { seedDatabase } from './seed.js';
import { setSocketIO } from './utils/notifications.js';
import {
  expireOverdueReservations,
  markStaleListings,
  sendNoResponseReminders,
} from './utils/reservations.js';

import authRoutes from './routes/auth.js';
import organisationRoutes from './routes/organisations.js';
import listingRoutes from './routes/listings.js';
import requestRoutes from './routes/requests.js';
import enquiryRoutes from './routes/enquiries.js';
import uploadRoutes, { UPLOADS_DIR } from './routes/uploads.js';
import notificationRoutes from './routes/notifications.js';
import adminRoutes from './routes/admin.js';
import supportRoutes from './routes/support.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 4000);
const JWT_SECRET = process.env.MSP_JWT_SECRET || 'msp-dev-secret-change-in-production-2026';

export function createApp() {
  const app = express();

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      contentSecurityPolicy: false,
    })
  );
  app.use(cors({ origin: true, credentials: true }));
  app.use(express.json({ limit: '4mb' }));

  const apiLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 300,
    standardHeaders: true,
    legacyHeaders: false,
  });
  app.use('/api', apiLimiter);

  // Serve uploaded photos/documents safely
  app.use('/uploads', express.static(UPLOADS_DIR));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'the-missing-spare-part', timestamp: new Date().toISOString() });
  });

  app.use('/api', authRoutes);
  app.use('/api', organisationRoutes);
  app.use('/api', listingRoutes);
  app.use('/api', requestRoutes);
  app.use('/api', enquiryRoutes);
  app.use('/api', uploadRoutes);
  app.use('/api', notificationRoutes);
  app.use('/api', adminRoutes);
  app.use('/api', supportRoutes);

  // Serve production Vite build if present
  const clientDist = path.resolve(__dirname, '../../client/dist');
  if (fs.existsSync(clientDist)) {
    app.use(express.static(clientDist));
    app.get(/^(?!\/api|\/uploads|\/socket\.io).*/, (_req, res) => {
      res.sendFile(path.join(clientDist, 'index.html'));
    });
  }

  // Error handler
  app.use((err, _req, res, _next) => {
    console.error('API error:', err);
    res.status(err.status || 500).json({ error: err.message || 'Internal server error' });
  });

  return app;
}

if (process.argv[1] && process.argv[1].endsWith('index.js')) {
  seedDatabase();
  expireOverdueReservations();
  markStaleListings();

  const app = createApp();
  const server = http.createServer(app);
  const io = new SocketIOServer(server, {
    cors: { origin: true, credentials: true },
  });

  io.use((socket, next) => {
    const token = socket.handshake.auth?.token;
    if (!token) return next();
    try {
      const payload = jwt.verify(token, JWT_SECRET);
      const user = db.prepare('SELECT id, organisationId FROM users WHERE id = ?').get(payload.sub);
      if (user) {
        socket.data.userId = user.id;
        socket.data.organisationId = user.organisationId;
      }
    } catch {
      // allow unauthenticated socket without rooms
    }
    next();
  });

  io.on('connection', (socket) => {
    if (socket.data.userId) {
      socket.join(`user:${socket.data.userId}`);
    }
    if (socket.data.organisationId) {
      socket.join(`org:${socket.data.organisationId}`);
    }
  });

  setSocketIO(io);

  // Periodic background automation (Section 9) every 60s
  const interval = setInterval(() => {
    expireOverdueReservations();
    sendNoResponseReminders();
    markStaleListings();
  }, 60 * 1000);
  interval.unref();

  server.listen(PORT, () => {
    console.log(`The Missing Spare Part API listening on http://localhost:${PORT}`);
  });
}
