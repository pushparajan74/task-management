const express      = require('express');
const http         = require('http');
const path         = require('path');
const cors         = require('cors');
const cookieParser = require('cookie-parser');
const { WebSocketServer } = require('ws');

const app    = express();
const server = http.createServer(app);
const wss    = new WebSocketServer({ server });

// ─── Middleware ────────────────────────────────────────────────────────────────
app.use(cors({ origin: true, credentials: true }));
app.use(express.json());
app.use(cookieParser());
app.use(express.static(path.join(__dirname, '..', 'public')));

// ─── WebSocket broadcast ──────────────────────────────────────────────────────
function broadcast(data) {
  const msg = JSON.stringify(data);
  wss.clients.forEach(client => {
    if (client.readyState === 1) client.send(msg);
  });
}

wss.on('connection', ws => {
  console.log('[WS] Client connected  — total:', wss.clients.size);
  ws.send(JSON.stringify({ type: 'connected', message: 'Real-time sync active' }));

  ws.on('close', () => {
    console.log('[WS] Client disconnected — total:', wss.clients.size);
    broadcast({ type: 'presence', online: wss.clients.size });
  });

  broadcast({ type: 'presence', online: wss.clients.size });
});

// ─── Routes ───────────────────────────────────────────────────────────────────
const { initDB } = require('./db');

initDB().then(() => {
  const authRoutes      = require('./routes/auth');
  const taskRoutes      = require('./routes/tasks');
  const projectRoutes   = require('./routes/projects');
  const analyticsRoutes = require('./routes/analytics');

  // Inject broadcast into task router
  taskRoutes.setBroadcast(broadcast);

  app.use('/api/auth',      authRoutes);
  app.use('/api/tasks',     taskRoutes);
  app.use('/api/projects',  projectRoutes);
  app.use('/api/analytics', analyticsRoutes);

  // SPA fallback — serve index.html for all unmatched routes
  app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, '..', 'public', 'index.html'));
  });

  // ─── Error handler ────────────────────────────────────────────────────────────
  app.use((err, req, res, next) => {
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  });

  // ─── Start ────────────────────────────────────────────────────────────────────
  const PORT = process.env.PORT || 3000;
  server.listen(PORT, () => {
    console.log(`\n🚀  TaskFlow Pro running at http://localhost:${PORT}`);
    console.log(`📡  WebSocket server active`);
    console.log(`🗄️   Database: taskflow.db\n`);
  });
}).catch(err => {
  console.error("Failed to initialize database:", err);
  process.exit(1);
});
