'use strict';
// TIC Plan: to-do list that generates a Gantt chart.
// Zero npm dependencies: Node 22+ (node:http, node:sqlite, fetch).

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');
const { seedTasks } = require('./seed');

const PORT = Number(process.env.PORT || 8080);
const BASE = (process.env.BASE_PATH || '/plan').replace(/\/+$/, '');
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const NEXTCLOUD_URL = (process.env.NEXTCLOUD_URL || '').replace(/\/+$/, '');
const list = (v) => (v || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
const ADMINS = list(process.env.PLAN_ADMINS);
const VIEWERS = list(process.env.PLAN_VIEWERS);
const ALLOWED = list(process.env.PLAN_ALLOWED); // empty = any valid login
const SESSION_DAYS = Number(process.env.SESSION_DAYS || 30);
const COOKIE_SECURE = process.env.COOKIE_SECURE !== 'false';
const COOKIE = 'ticplan';
const PUBLIC_DIR = path.join(__dirname, 'public');
const USERS_FILE = path.join(DATA_DIR, 'users.json');

const STATUSES = ['Not started', 'In progress', 'Blocked', 'Done'];
const { STEPS, CRITERIA } = require('./tic');

fs.mkdirSync(DATA_DIR, { recursive: true });

// ---------- Local accounts (optional, alternative to Nextcloud) ----------
function loadLocalUsers() {
  try { return JSON.parse(fs.readFileSync(USERS_FILE, 'utf8')); } catch { return {}; }
}
function hashPassword(pw, salt = crypto.randomBytes(16).toString('hex')) {
  return `scrypt:${salt}:${crypto.scryptSync(pw, salt, 64).toString('hex')}`;
}
function checkHash(pw, stored) {
  const [, salt, hex] = String(stored).split(':');
  if (!salt || !hex) return false;
  const a = Buffer.from(hex, 'hex');
  const b = crypto.scryptSync(pw, salt, 64);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// CLI: node server.js set-password <username> [display name]
if (process.argv[2] === 'set-password') {
  const username = (process.argv[3] || '').toLowerCase();
  if (!username) { console.error('Usage: node server.js set-password <username> [display name]'); process.exit(1); }
  const display = process.argv.slice(4).join(' ') || username;
  const rl = require('node:readline').createInterface({ input: process.stdin, output: process.stdout });
  rl.question(`Password for ${username}: `, (pw) => {
    rl.close();
    if (pw.length < 8) { console.error('Password must be at least 8 characters.'); process.exit(1); }
    const users = loadLocalUsers();
    users[username] = { display, hash: hashPassword(pw) };
    fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2), { mode: 0o600 });
    console.log(`Saved ${username}.`);
  });
  return;
}

// ---------- Database ----------
const db = new DatabaseSync(path.join(DATA_DIR, 'plan.db'));
db.exec(`
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS tasks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    step INTEGER NOT NULL CHECK (step BETWEEN 1 AND 10),
    title TEXT NOT NULL,
    owner TEXT NOT NULL DEFAULT '',
    start TEXT,
    due TEXT,
    status TEXT NOT NULL DEFAULT 'Not started',
    milestone INTEGER NOT NULL DEFAULT 0,
    notes TEXT NOT NULL DEFAULT '',
    criterion INTEGER,
    contributors TEXT NOT NULL DEFAULT '',
    evidence TEXT NOT NULL DEFAULT '',
    sort INTEGER NOT NULL DEFAULT 0,
    version INTEGER NOT NULL DEFAULT 1,
    updated_at TEXT NOT NULL,
    updated_by TEXT NOT NULL DEFAULT ''
  );
  CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY, username TEXT NOT NULL, display TEXT NOT NULL,
    role TEXT NOT NULL, expires INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS users (
    username TEXT PRIMARY KEY, display TEXT NOT NULL, role TEXT NOT NULL, last_seen TEXT NOT NULL
  );
`);

const now = () => new Date().toISOString();
if (db.prepare('SELECT COUNT(*) AS n FROM tasks').get().n === 0 &&
    !db.prepare("SELECT 1 FROM settings WHERE key='seeded'").get()) {
  const ins = db.prepare(`INSERT INTO tasks (step,title,owner,start,due,status,milestone,notes,criterion,sort,updated_at,updated_by)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,'seed')`);
  seedTasks.forEach((t, i) => ins.run(t.step, t.title, t.owner || '', t.start || null, t.due || null,
    t.status || 'Not started', t.milestone ? 1 : 0, t.notes || '', t.criterion || null, (i + 1) * 10, now()));
  db.prepare("INSERT OR REPLACE INTO settings VALUES ('seeded','1')").run();
  db.prepare("INSERT OR IGNORE INTO settings VALUES ('currentStep','1')").run();
  db.prepare("INSERT OR IGNORE INTO settings VALUES ('circleName','TIC-A-Dee-Doo-Dah')").run();
}
db.prepare("DELETE FROM sessions WHERE expires < ?").run(Date.now());

function getSettings() {
  const out = {};
  for (const r of db.prepare('SELECT key, value FROM settings').all()) out[r.key] = r.value;
  return { currentStep: Number(out.currentStep || 1), circleName: out.circleName || '' };
}

// ---------- Auth ----------
function roleFor(username) {
  const u = username.toLowerCase();
  if (ADMINS.includes(u)) return 'admin';
  if (VIEWERS.includes(u)) return 'viewer';
  return 'member';
}

async function verifyNextcloud(username, password) {
  if (!NEXTCLOUD_URL) return null;
  const auth = Buffer.from(`${username}:${password}`).toString('base64');
  const res = await fetch(`${NEXTCLOUD_URL}/ocs/v1.php/cloud/user?format=json`, {
    headers: { Authorization: `Basic ${auth}`, 'OCS-APIRequest': 'true', Accept: 'application/json' },
    signal: AbortSignal.timeout(10000),
  });
  if (res.status !== 200) return null;
  const body = await res.json().catch(() => null);
  const data = body && body.ocs && body.ocs.data;
  if (!data || !data.id) return null;
  return { username: String(data.id).toLowerCase(), display: data['display-name'] || data.displayname || data.id };
}

function verifyLocal(username, password) {
  const u = loadLocalUsers()[username.toLowerCase()];
  if (!u || !checkHash(password, u.hash)) return null;
  return { username: username.toLowerCase(), display: u.display || username };
}

const attempts = new Map(); // ip -> {n, until}
function rateLimited(ip) {
  const a = attempts.get(ip);
  return a && a.n >= 8 && a.until > Date.now();
}
function noteFailure(ip) {
  const a = attempts.get(ip) || { n: 0, until: 0 };
  a.n = a.until > Date.now() ? a.n + 1 : 1;
  a.until = Date.now() + 15 * 60 * 1000;
  attempts.set(ip, a);
}

function parseCookies(req) {
  const out = {};
  for (const part of (req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}
function sessionFor(req) {
  const token = parseCookies(req)[COOKIE];
  if (!token) return null;
  const s = db.prepare('SELECT * FROM sessions WHERE token = ?').get(token);
  if (!s || s.expires < Date.now()) return null;
  return { token, username: s.username, display: s.display, role: roleFor(s.username) };
}
function setCookie(res, token, maxAge) {
  res.setHeader('Set-Cookie', `${COOKIE}=${token}; Path=${BASE || '/'}; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${COOKIE_SECURE ? '; Secure' : ''}`);
}

// ---------- Helpers ----------
function send(res, status, body, type = 'application/json; charset=utf-8') {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}
function readJson(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', (c) => { size += c.length; if (size > 100000) { reject(new Error('too large')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}); } catch (e) { reject(e); } });
    req.on('error', reject);
  });
}
const isDate = (v) => v === null || v === '' || (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v)));

function cleanTask(input, existing = {}) {
  const t = { ...existing, ...input };
  const errors = [];
  t.title = String(t.title || '').trim().slice(0, 200);
  if (!t.title) errors.push('Title is required.');
  t.step = Number(t.step);
  if (!(t.step >= 1 && t.step <= 10)) errors.push('Step must be 1 to 10.');
  t.owner = String(t.owner || '').trim().slice(0, 80);
  t.notes = String(t.notes || '').slice(0, 4000);
  t.contributors = String(t.contributors || '').trim().slice(0, 300);
  t.evidence = String(t.evidence || '').trim().slice(0, 1000);
  t.criterion = t.criterion === null || t.criterion === '' || t.criterion === undefined ? null : Number(t.criterion);
  if (t.criterion !== null && !(t.criterion >= 1 && t.criterion <= CRITERIA.length)) errors.push('Pick a valid evaluation criterion.');
  if (!STATUSES.includes(t.status)) t.status = 'Not started';
  t.milestone = t.milestone ? 1 : 0;
  if (!isDate(t.start)) errors.push('Start date is not valid.');
  if (!isDate(t.due)) errors.push('Due date is not valid.');
  t.start = t.start || null; t.due = t.due || null;
  if (t.milestone && !t.start && t.due) t.start = t.due;
  if (t.milestone && t.start && !t.due) t.due = t.start;
  if (t.start && t.due && t.due < t.start) errors.push('Due date is before the start date.');
  return { t, errors };
}

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.json': 'application/json' };

function serveStatic(res, rel) {
  const file = path.normalize(path.join(PUBLIC_DIR, rel || 'index.html'));
  if (!file.startsWith(PUBLIC_DIR + path.sep)) return send(res, 404, 'Not found', 'text/plain');
  fs.readFile(file, (err, buf) => {
    if (err) return send(res, 404, 'Not found', 'text/plain');
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache',
      'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin',
      'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'self'" });
    res.end(buf);
  });
}

// ---------- Routes ----------
async function api(req, res, route, session) {
  const method = req.method;
  const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();

  // Writes must come from our own page (CSRF guard on top of SameSite=Strict).
  if (method !== 'GET' && req.headers['x-requested-with'] !== 'ticplan') return send(res, 403, { error: 'Forbidden' });

  if (route === 'login' && method === 'POST') {
    if (rateLimited(ip)) return send(res, 429, { error: 'Too many attempts. Try again in 15 minutes.' });
    const body = await readJson(req);
    const username = String(body.username || '').trim();
    const password = String(body.password || '');
    if (!username || !password) return send(res, 400, { error: 'Enter your username and password.' });
    let user = verifyLocal(username, password);
    if (!user) {
      try { user = await verifyNextcloud(username, password); }
      catch { return send(res, 502, { error: 'Could not reach Nextcloud to check your password.' }); }
    }
    if (!user || (ALLOWED.length && !ALLOWED.includes(user.username))) {
      noteFailure(ip);
      return send(res, 401, { error: 'Username or password not recognised.' });
    }
    attempts.delete(ip);
    const token = crypto.randomBytes(32).toString('hex');
    const role = roleFor(user.username);
    db.prepare('INSERT INTO sessions VALUES (?,?,?,?,?)').run(token, user.username, user.display, role, Date.now() + SESSION_DAYS * 86400000);
    db.prepare('INSERT OR REPLACE INTO users VALUES (?,?,?,?)').run(user.username, user.display, role, now());
    setCookie(res, token, SESSION_DAYS * 86400);
    return send(res, 200, { username: user.username, display: user.display, role });
  }

  if (!session) return send(res, 401, { error: 'Please sign in.' });

  if (route === 'logout' && method === 'POST') {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(session.token);
    setCookie(res, '', 0);
    return send(res, 200, { ok: true });
  }
  if (route === 'me' && method === 'GET') {
    return send(res, 200, { username: session.username, display: session.display, role: session.role });
  }
  if (route === 'state' && method === 'GET') {
    return send(res, 200, {
      me: { username: session.username, display: session.display, role: session.role },
      settings: getSettings(),
      statuses: STATUSES,
      steps: STEPS,
      criteria: CRITERIA,
      users: db.prepare('SELECT username, display, role FROM users ORDER BY display').all().map((u) => ({ ...u, role: roleFor(u.username) })),
      tasks: db.prepare('SELECT * FROM tasks ORDER BY step, sort, id').all(),
    });
  }

  const canEdit = session.role === 'admin' || session.role === 'member';

  if (route === 'settings' && method === 'PUT') {
    if (session.role !== 'admin') return send(res, 403, { error: 'Only the Circle Leader can change this.' });
    const body = await readJson(req);
    if (body.currentStep !== undefined) {
      const n = Number(body.currentStep);
      if (!(n >= 1 && n <= 10)) return send(res, 400, { error: 'Step must be 1 to 10.' });
      db.prepare("INSERT OR REPLACE INTO settings VALUES ('currentStep', ?)").run(String(n));
    }
    if (body.circleName !== undefined) {
      db.prepare("INSERT OR REPLACE INTO settings VALUES ('circleName', ?)").run(String(body.circleName).slice(0, 80));
    }
    return send(res, 200, getSettings());
  }

  if (route === 'tasks' && method === 'POST') {
    if (!canEdit) return send(res, 403, { error: 'Your login is read-only.' });
    const { t, errors } = cleanTask(await readJson(req));
    if (errors.length) return send(res, 400, { error: errors.join(' ') });
    const sort = (db.prepare('SELECT MAX(sort) AS m FROM tasks WHERE step = ?').get(t.step).m || 0) + 10;
    const r = db.prepare(`INSERT INTO tasks (step,title,owner,start,due,status,milestone,notes,criterion,contributors,evidence,sort,updated_at,updated_by)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(t.step, t.title, t.owner, t.start, t.due, t.status, t.milestone, t.notes,
      t.criterion, t.contributors, t.evidence, sort, now(), session.display);
    return send(res, 201, db.prepare('SELECT * FROM tasks WHERE id = ?').get(r.lastInsertRowid));
  }

  const m = route.match(/^tasks\/(\d+)$/);
  if (m) {
    const id = Number(m[1]);
    const existing = db.prepare('SELECT * FROM tasks WHERE id = ?').get(id);
    if (!existing) return send(res, 404, { error: 'That task no longer exists.' });
    if (!canEdit) return send(res, 403, { error: 'Your login is read-only.' });
    if (method === 'DELETE') {
      db.prepare('DELETE FROM tasks WHERE id = ?').run(id);
      return send(res, 200, { ok: true });
    }
    if (method === 'PUT') {
      const body = await readJson(req);
      if (body.version !== undefined && Number(body.version) !== existing.version) {
        return send(res, 409, { error: `${existing.updated_by || 'Someone'} changed this task while you were editing. Your copy has been refreshed.`, task: existing });
      }
      const { t, errors } = cleanTask(body, existing);
      if (errors.length) return send(res, 400, { error: errors.join(' ') });
      db.prepare(`UPDATE tasks SET step=?, title=?, owner=?, start=?, due=?, status=?, milestone=?, notes=?,
        criterion=?, contributors=?, evidence=?, version=version+1, updated_at=?, updated_by=? WHERE id=?`)
        .run(t.step, t.title, t.owner, t.start, t.due, t.status, t.milestone, t.notes,
          t.criterion, t.contributors, t.evidence, now(), session.display, id);
      return send(res, 200, db.prepare('SELECT * FROM tasks WHERE id = ?').get(id));
    }
  }

  return send(res, 404, { error: 'Not found' });
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x');
    let p = url.pathname;
    if (p === '/healthz') return send(res, 200, 'ok', 'text/plain');
    if (BASE) {
      if (p === BASE) { res.writeHead(301, { Location: BASE + '/' }); return res.end(); }
      if (!p.startsWith(BASE + '/')) return send(res, 404, 'Not found', 'text/plain');
      p = p.slice(BASE.length);
    }
    if (p.startsWith('/api/')) return await api(req, res, p.slice(5), sessionFor(req));
    return serveStatic(res, p === '/' ? 'index.html' : p.slice(1));
  } catch (e) {
    console.error(e);
    if (!res.headersSent) send(res, 500, { error: 'Server error' });
  }
});

server.listen(PORT, () => {
  console.log(`TIC Plan listening on :${PORT}${BASE}/  (Nextcloud: ${NEXTCLOUD_URL || 'off'}, local users: ${Object.keys(loadLocalUsers()).length})`);
});
