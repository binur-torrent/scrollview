require('./env').loadEnv();
const express = require('express');
const http = require('http');
const multer = require('multer');
const QRCode = require('qrcode');
const { Server } = require('socket.io');
const { randomBytes } = require('crypto');
const { execFile } = require('child_process');
const { promisify } = require('util');
const fs = require('fs/promises');
const path = require('path');
const { premiumUser } = require('./premium');
const { pairingBaseUrl } = require('./urls');

const execFileAsync = promisify(execFile);
const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });
const port = Number(process.env.PORT || 3000);
const uploadDir = process.env.SLIDEPILOT_DATA_DIR || path.join(__dirname, '..', 'uploads');
const sessionFile = path.join(uploadDir, 'sessions.json');
const sessions = new Map();
const allowed = new Set(['.pdf', '.pptx', '.ppt']);

function code() {
  let value;
  do value = randomBytes(4).toString('hex').slice(0, 6).toUpperCase();
  while (sessions.has(value));
  return value;
}

async function saveSessions() {
  const saved = [...sessions.values()].map(({ id, presenterKey, fileName, pdfName, index, count, created }) => ({ id, presenterKey, fileName, pdfName, index, count, created }));
  await fs.writeFile(sessionFile, JSON.stringify(saved));
}

async function loadSessions() {
  let saved;
  try { saved = JSON.parse(await fs.readFile(sessionFile, 'utf8')); }
  catch (error) { if (error.code === 'ENOENT') return; throw error; }
  for (const item of saved) {
    if (!/^[A-F0-9]{6}$/.test(item.id) || item.pdfName !== `${item.id}.pdf`) continue;
    try { await fs.access(path.join(uploadDir, item.pdfName)); }
    catch { continue; }
    sessions.set(item.id, { ...item, controllers: new Set() });
  }
}

const upload = multer({
  dest: uploadDir,
  limits: { fileSize: 100 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(allowed.has(ext) ? null : new Error('Use a PDF, PPTX, or PPT file.'), allowed.has(ext));
  }
});

app.use(express.static(path.join(__dirname, '..', 'web')));
app.use(express.json());
app.get('/healthz', (_req, res) => res.json({ ok: true }));
app.use('/vendor/pdfjs', express.static(path.join(__dirname, '..', 'node_modules', 'pdfjs-dist', 'build')));
app.get('/uploads/:file', (req, res) => {
  if (!/^[A-F0-9]{6}\.pdf$/.test(req.params.file)) return res.sendStatus(404);
  res.set('Cache-Control', 'no-store').sendFile(path.join(uploadDir, req.params.file));
});

app.post('/api/presentations', upload.single('file'), async (req, res, next) => {
  if (!req.file) return res.status(400).json({ error: 'Choose a presentation file.' });
  const ext = path.extname(req.file.originalname).toLowerCase();
  const id = code();
  const presenterKey = randomBytes(24).toString('hex');
  let pdfName = `${id}.pdf`;
  try {
    if (ext === '.pdf') {
      await fs.rename(req.file.path, path.join(uploadDir, pdfName));
    } else {
      const source = path.join(uploadDir, `${id}${ext}`);
      await fs.rename(req.file.path, source);
      try {
        await execFileAsync('soffice', ['-env:UserInstallation=file:///tmp/slidepilot-lo', '--headless', '--convert-to', 'pdf', '--outdir', uploadDir, source], { timeout: 120000 });
        await fs.access(path.join(uploadDir, pdfName));
      } finally {
        await fs.rm(source, { force: true });
      }
    }
    const baseUrl = pairingBaseUrl(req, port);
    const pairUrl = `${baseUrl}/pair/${id}`;
    const qr = await QRCode.toDataURL(pairUrl, { margin: 1, width: 320, color: { dark: '#101827', light: '#FFFFFFFF' } });
    sessions.set(id, { id, presenterKey, fileName: req.file.originalname, pdfName, index: 0, count: 0, controllers: new Set(), created: Date.now() });
    await saveSessions();
    res.json({ id, presenterKey, fileName: req.file.originalname, pdfUrl: `/uploads/${pdfName}`, pairUrl, qr });
  } catch (error) {
    sessions.delete(id);
    await fs.rm(req.file.path, { force: true }).catch(() => {});
    await fs.rm(path.join(uploadDir, pdfName), { force: true }).catch(() => {});
    next(error);
  }
});

app.get('/api/sessions/:id', (req, res) => {
  const session = sessions.get(req.params.id.toUpperCase());
  if (!session) return res.status(404).json({ error: 'Session not found or expired.' });
  res.json({ id: session.id, fileName: session.fileName, index: session.index, count: session.count });
});

app.post('/api/sessions/restore', async (req, res, next) => {
  const { id, presenterKey, fileName } = req.body || {};
  if (!/^[A-F0-9]{6}$/.test(id) || !/^[a-f0-9]{48}$/.test(presenterKey) || typeof fileName !== 'string') return res.status(400).json({ error: 'Invalid saved presentation.' });
  let session = sessions.get(id);
  if (session && session.presenterKey !== presenterKey) return res.status(403).json({ error: 'Presentation unavailable.' });
  try {
    await fs.access(path.join(uploadDir, `${id}.pdf`));
    if (!session) {
      session = { id, presenterKey, fileName, pdfName: `${id}.pdf`, index: 0, count: 0, controllers: new Set(), created: Date.now() };
      sessions.set(id, session);
      await saveSessions();
    }
    const pairUrl = `${pairingBaseUrl(req, port)}/pair/${id}`;
    const qr = await QRCode.toDataURL(pairUrl, { margin: 1, width: 320, color: { dark: '#101827', light: '#FFFFFFFF' } });
    res.json({ id, presenterKey, fileName: session.fileName, pdfUrl: `/uploads/${id}.pdf`, pairUrl, qr, index: session.index });
  } catch (error) {
    if (error.code === 'ENOENT') return res.status(404).json({ error: 'Presentation file no longer exists.' });
    next(error);
  }
});

app.get('/pair/:id', (req, res) => res.sendFile(path.join(__dirname, '..', 'web', 'pair.html')));

io.on('connection', socket => {
  socket.on('presenter:join', ({ id, presenterKey } = {}, reply = () => {}) => {
    const session = sessions.get(String(id).toUpperCase());
    if (!session || session.presenterKey !== presenterKey) return reply({ error: 'Presentation unavailable.' });
    socket.join(`presenter:${session.id}`);
    socket.data.presenter = session.id;
    reply({ ok: true, index: session.index, count: session.count });
    io.to(`presenter:${session.id}`).emit('controller:count', session.controllers.size);
  });

  socket.on('controller:join', ({ id } = {}, reply = () => {}) => {
    const session = sessions.get(String(id).toUpperCase());
    if (!session) return reply({ error: 'Session not found or expired.' });
    if (socket.data.controller) leaveController(socket);
    session.controllers.add(socket.id);
    socket.data.controller = session.id;
    socket.data.accessToken = null;
    socket.data.premiumCheckedAt = 0;
    socket.join(`controller:${session.id}`);
    reply({ ok: true, fileName: session.fileName, index: session.index, count: session.count });
    io.to(`presenter:${session.id}`).emit('controller:count', session.controllers.size);
  });

  socket.on('controller:premium', async ({ accessToken } = {}, reply = () => {}) => {
    if (!sessions.has(socket.data.controller)) return reply({ error: 'Controller is not paired.' });
    const userId = await premiumUser(accessToken);
    socket.data.accessToken = userId ? accessToken : null;
    socket.data.premiumCheckedAt = userId ? Date.now() : 0;
    reply({ ok: !!userId });
  });

  socket.on('presenter:state', ({ index, count } = {}) => {
    const session = sessions.get(socket.data.presenter);
    if (!session) return;
    if (!Number.isInteger(index) || !Number.isInteger(count) || count < 1 || index < 0 || index >= count) return;
    session.index = index;
    session.count = count;
    saveSessions().catch(console.error);
    io.to(`controller:${session.id}`).emit('presentation:state', { index, count });
  });

  socket.on('controller:move', ({ direction } = {}, reply = () => {}) => {
    const session = sessions.get(socket.data.controller);
    if (!session || ![-1, 1].includes(direction)) return reply({ error: 'Controller is not paired.' });
    io.to(`presenter:${session.id}`).emit('presentation:move', { direction });
    reply({ ok: true });
  });

  socket.on('controller:tool', async ({ type, x, y, dx, dy, value } = {}, reply = () => {}) => {
    const session = sessions.get(socket.data.controller);
    if (!session) return reply({ error: 'Controller is not paired.' });
    if (!socket.data.accessToken) return reply({ error: 'Premium subscription required.' });
    if (Date.now() - socket.data.premiumCheckedAt > 5000) {
      if (!await premiumUser(socket.data.accessToken)) { socket.data.accessToken = null; return reply({ error: 'Premium subscription required.' }); }
      socket.data.premiumCheckedAt = Date.now();
    }
    const valid = type === 'laser' ? [x, y].every(n => Number.isFinite(n) && n >= 0 && n <= 1)
      : type === 'touchpad' ? [dx, dy].every(n => Number.isFinite(n) && Math.abs(n) <= 1)
      : type === 'volume' ? Number.isFinite(value) && value >= 0 && value <= 100
      : type === 'mute' ? typeof value === 'boolean' : false;
    if (!valid) return reply({ error: 'Invalid control input.' });
    io.to(`presenter:${session.id}`).emit('presentation:tool', { type, x, y, dx, dy, value });
    reply({ ok: true });
  });

  socket.on('disconnect', () => leaveController(socket));
});

function leaveController(socket) {
  const session = sessions.get(socket.data.controller);
  if (session) {
    session.controllers.delete(socket.id);
    io.to(`presenter:${session.id}`).emit('controller:count', session.controllers.size);
  }
  socket.data.controller = undefined;
}

app.use((error, _req, res, _next) => {
  console.error(error);
  res.status(error.code === 'LIMIT_FILE_SIZE' ? 413 : 400).json({ error: error.code === 'LIMIT_FILE_SIZE' ? 'File is too large (100 MB maximum).' : error.message || 'Could not open presentation.' });
});

async function main() {
  await fs.mkdir(uploadDir, { recursive: true });
  await loadSessions();
  server.listen(port, '0.0.0.0', () => console.log(`Slidepilot: http://localhost:${port}  Pairing: ${pairingBaseUrl({ protocol:'http' }, port)}`));
}
main().catch(console.error);
