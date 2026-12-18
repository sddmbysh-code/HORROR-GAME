// Specimen Zero - server multiplayer (WebSocket). Jalankan: npm install && npm start
const http = require('http'), fs = require('fs'), path = require('path'), zlib = require('zlib');
const { WebSocketServer } = require('ws');

const PORT = +process.env.PORT || 3000;
const MAX_PLAYERS = +process.env.MAX_PLAYERS || 8;
const rooms = new Map(); // kode -> { peers: Map(id -> peer), dirty }

// ---- File statis: game + library Three.js lokal (cadangan kalau CDN diblokir) ----
const FILES = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/index.html': ['index.html', 'text/html; charset=utf-8'],
  '/vendor/three.min.js': ['node_modules/three/build/three.min.js', 'application/javascript'],
  '/vendor/GLTFLoader.js': ['node_modules/three/examples/js/loaders/GLTFLoader.js', 'application/javascript'],
};
const cache = {};
function load(rel) {
  if (cache[rel]) return cache[rel];
  const buf = fs.readFileSync(path.join(__dirname, rel));
  return (cache[rel] = { raw: buf, gz: zlib.gzipSync(buf, { level: 6 }) });
}

const server = http.createServer((req, res) => {
  const url = req.url.split('?')[0];
  if (url === '/healthz') {
    let players = 0; rooms.forEach((r) => (players += r.peers.size));
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ ok: true, rooms: rooms.size, players }));
  }
  const f = FILES[url];
  if (!f) { res.writeHead(404); return res.end('Tidak ditemukan'); }
  try {
    const d = load(f[0]), gz = /\bgzip\b/.test(req.headers['accept-encoding'] || '');
    res.writeHead(200, { 'Content-Type': f[1], 'Cache-Control': 'no-cache', ...(gz ? { 'Content-Encoding': 'gzip' } : {}) });
    res.end(gz ? d.gz : d.raw);
  } catch (e) {
    res.writeHead(500); res.end('File ' + f[0] + ' tidak ditemukan. Taruh game di folder yang sama dengan nama index.html (dan jalankan npm install).');
  }
});

// ---- WebSocket: satu room = satu kode. Server hanya meneruskan pesan; logika game tetap di klien. ----
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 64 * 1024 });
const rid = () => Math.random().toString(36).slice(2, 8);
const send = (ws, o) => { if (ws.readyState === 1) ws.send(JSON.stringify(o)); };

wss.on('connection', (ws, req) => {
  const q = new URL(req.url, 'http://x').searchParams;
  const code = (q.get('room') || 'rumah').toLowerCase().replace(/[^a-z0-9_.-]/g, '').slice(0, 12) || 'rumah';
  let room = rooms.get(code);
  if (!room) rooms.set(code, (room = { peers: new Map(), dirty: false }));
  if (room.peers.size >= MAX_PLAYERS) { send(ws, { t: 'full' }); return ws.close(1008, 'room penuh'); }

  const joinedAt = Date.now();
  // jt dipegang server: urutan masuk yang sama untuk semua pemain, jadi penentuan host tidak bergantung jam HP.
  const peer = { id: rid(), ws, pres: { jt: joinedAt }, alive: true, tokens: 200, last: joinedAt };
  room.peers.set(peer.id, peer);
  send(ws, { t: 'welcome', id: peer.id });
  room.dirty = true;
  ws.on('pong', () => (peer.alive = true));

  ws.on('message', (raw) => {
    const now = Date.now();
    peer.tokens = Math.min(200, peer.tokens + ((now - peer.last) / 1000) * 150); peer.last = now; // batas ~150 pesan/detik
    if (peer.tokens < 1) return; peer.tokens--;
    let m; try { m = JSON.parse(raw); } catch (e) { return; }
    if (!m || typeof m !== 'object') return;
    if (m.t === 'pres' && m.v && typeof m.v === 'object') {
      delete m.v.jt; Object.assign(peer.pres, m.v); room.dirty = true;
    } else if (m.t === 'emit' && typeof m.topic === 'string') {
      const out = JSON.stringify({ t: 'ev', from: peer.id, topic: m.topic.slice(0, 16), data: m.data });
      room.peers.forEach((p) => { if (p !== peer && p.ws.readyState === 1) p.ws.send(out); });
    }
  });

  ws.on('close', () => {
    room.peers.delete(peer.id); room.dirty = true;
    if (!room.peers.size) rooms.delete(code);
  });
  ws.on('error', () => {});
});

// Kirim daftar pemain + presence 10x/detik (hanya kalau ada perubahan).
setInterval(() => rooms.forEach((r) => {
  if (!r.dirty) return; r.dirty = false;
  const p = {}; r.peers.forEach((x) => (p[x.id] = x.pres));
  const out = JSON.stringify({ t: 'peers', p });
  r.peers.forEach((x) => { if (x.ws.readyState === 1) x.ws.send(out); });
}), 100);

// Buang koneksi mati.
setInterval(() => wss.clients.forEach((ws) => {
  if (ws.isDead) return ws.terminate();
  ws.isDead = true; ws.once('pong', () => (ws.isDead = false)); try { ws.ping(); } catch (e) { /* abaikan */ }
}), 15000);

server.listen(PORT, '0.0.0.0', () => {
  const ips = Object.values(require('os').networkInterfaces()).flat().filter((i) => i && i.family === 'IPv4' && !i.internal).map((i) => i.address);
  console.log(`Specimen Zero server jalan di port ${PORT}`);
  console.log(`  Di perangkat ini : http://localhost:${PORT}`);
  ips.forEach((ip) => console.log(`  Teman satu WiFi  : http://${ip}:${PORT}`));
});
