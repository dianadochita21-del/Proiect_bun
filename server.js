/* ==========================================================================
   GeoFitt – server.js
   Server local Node.js (fără dependențe externe, fără SQL) pentru:
   1. Servirea tuturor paginilor HTML, CSS, JS, imagini și video (inclusiv Range)
   2. Persistență comună în JSON (data/db.json)
   3. Conturi clienți: înregistrare, autentificare (scrypt + cookie semnat),
      profil, activare abonament și rezervări la clase (Regula 7)
   4. Sincronizare bidirecțională între admin.html și site-ul public
   Pornire: node server.js (implicit http://localhost:3000)
   ========================================================================== */
'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { URL } = require('node:url');

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';
const ROOT_DIR = __dirname;
const DATA_DIR = path.join(ROOT_DIR, 'data');
const DB_PATH = path.join(DATA_DIR, 'db.json');
const SECRET_PATH = path.join(DATA_DIR, '.session-secret');

const ADMIN_DEMO_USER = 'admin';
const ADMIN_DEMO_PASS = 'geofitt2026';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.mp4': 'video/mp4',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8'
};

/* ---------- Utilitare date & text (identice cu store.js) ---------- */
const pad2 = (n) => String(n).padStart(2, '0');

function formatDateISO(d) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function todayISO() {
  return formatDateISO(new Date());
}

function shiftFromToday(daysOffset) {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  return formatDateISO(d);
}

function isValidDate(str) {
  if (typeof str !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(str)) return false;
  const [y, m, d] = str.split('-').map(Number);
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

function calculateExpirationDate(startDateStr, durationDays) {
  if (!isValidDate(startDateStr)) return null;
  const dur = Number(durationDays);
  if (!Number.isInteger(dur) || dur <= 0) return null;
  const [y, m, d] = startDateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + dur));
  return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
}

function normText(s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
}

/* ---------- Securitate parole & cookie-uri de sesiune ---------- */
function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
}

function getSessionSecret() {
  ensureDataDir();
  if (fs.existsSync(SECRET_PATH)) {
    const val = fs.readFileSync(SECRET_PATH, 'utf8').trim();
    if (val.length >= 32) return val;
  }
  const secret = crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(SECRET_PATH, secret, 'utf8');
  return secret;
}

const SESSION_SECRET = getSessionSecret();

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  try {
    const derived = crypto.scryptSync(String(password), salt, 64);
    const keyBuf = Buffer.from(keyHex, 'hex');
    if (derived.length !== keyBuf.length) return false;
    return crypto.timingSafeEqual(derived, keyBuf);
  } catch (e) {
    return false;
  }
}

function signToken(payloadObj) {
  const payload = Buffer.from(JSON.stringify(payloadObj)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyToken(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [payload, sig] = token.split('.');
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  try {
    if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (data.exp && Date.now() > data.exp) return null;
    return data;
  } catch (e) {
    return null;
  }
}

function parseCookies(req) {
  const raw = req.headers.cookie || '';
  const out = {};
  raw.split(';').forEach((part) => {
    const idx = part.indexOf('=');
    if (idx > 0) {
      const k = part.slice(0, idx).trim();
      const v = part.slice(idx + 1).trim();
      out[k] = decodeURIComponent(v);
    }
  });
  return out;
}

function setCookieHeader(name, value, maxAgeSec = 60 * 60 * 24 * 7) {
  return `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSec}`;
}

function clearCookieHeader(name) {
  return `${name}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}

/* ---------- Date inițiale + Persistență JSON ---------- */
function createSeedDB() {
  const today = todayISO();
  const subStartActive = shiftFromToday(-10);
  const subStartExpiring1 = shiftFromToday(-27);
  const subStartExpiring2 = shiftFromToday(-24);
  const subStartExpired = shiftFromToday(-42);

  const planTypes = [
    { id: 'plan-start', name: 'Start', price: 149, durationDays: 30, description: 'Acces forță și cardio, evaluare inițială' },
    { id: 'plan-pro', name: 'Pro', price: 219, durationDays: 30, description: 'Acces complet + funcțional + 4 clase de grup/lună' },
    { id: 'plan-elite', name: 'Elite', price: 349, durationDays: 30, description: 'Clase nelimitate + 2 sesiuni PT + saună' },
    { id: 'plan-student', name: 'Student', price: 99, durationDays: 30, description: 'Până la 16:00 + weekend, 2 clase de grup/lună' },
    { id: 'plan-trimestru', name: 'Pro Trimestrial', price: 589, durationDays: 90, description: 'Abonament Pro pe 3 luni cu discount' }
  ];

  const instructors = [
    { id: 'inst-1', name: 'Andrei Pop', role: 'Antrenor principal & Forță', contact: 'andrei.pop@geofitt.ro', activities: ['Forță', 'HIIT', 'Spinning'], active: true },
    { id: 'inst-2', name: 'Ioana Mureșan', role: 'Cardio & HIIT', contact: 'ioana.muresan@geofitt.ro', activities: ['HIIT', 'Spinning', 'Cardio'], active: true },
    { id: 'inst-3', name: 'Diana Rus', role: 'Yoga & Mobilitate', contact: 'diana.rus@geofitt.ro', activities: ['Yoga', 'Pilates', 'Mobilitate'], active: true },
    { id: 'inst-4', name: 'Mihai Ardelean', role: 'Nutriție & Condiționare', contact: 'mihai.ardelean@geofitt.ro', activities: ['Condiționare', 'Forță'], active: true },
    { id: 'inst-5', name: 'Raluca Sabo', role: 'Kinetoterapeut', contact: 'raluca.sabo@geofitt.ro', activities: ['Recuperare', 'Pilates', 'Mobilitate'], active: true },
    { id: 'inst-6', name: 'Vlad Chereji', role: 'Funcțional & Anduranță', contact: 'vlad.chereji@geofitt.ro', activities: ['Funcțional', 'HIIT', 'Forță'], active: true }
  ];

  const members = [
    { id: 'mem-1', code: 'GF-101', name: 'Maria Ionescu', contact: '0741 210 301', joinDate: shiftFromToday(-120) },
    { id: 'mem-2', code: 'GF-102', name: 'Radu Marinescu', contact: '0722 415 802', joinDate: shiftFromToday(-95) },
    { id: 'mem-3', code: 'GF-103', name: 'Elena Georgescu', contact: 'elena.g@exemplu.ro', joinDate: shiftFromToday(-60) },
    { id: 'mem-4', code: 'GF-104', name: 'Cristian Dumitru', contact: '0744 881 120', joinDate: shiftFromToday(-45) },
    { id: 'mem-5', code: 'GF-105', name: 'Alina Popa', contact: '0755 320 914', joinDate: shiftFromToday(-30) },
    { id: 'mem-6', code: 'GF-106', name: 'Ștefan Vasile', contact: '0731 609 441', joinDate: shiftFromToday(-27) },
    { id: 'mem-7', code: 'GF-107', name: 'Teodora Stan', contact: 'teodora.s@exemplu.ro', joinDate: shiftFromToday(-24) },
    { id: 'mem-8', code: 'GF-108', name: 'Bogdan Nistor', contact: '0766 112 730', joinDate: shiftFromToday(-42) },
    { id: 'mem-9', code: 'GF-109', name: 'Daria Moldovan', contact: '0748 903 512', joinDate: shiftFromToday(-10) },
    { id: 'mem-10', code: 'GF-110', name: 'Alexandru Toma', contact: 'alex.toma@exemplu.ro', joinDate: today }
  ];

  const subscriptions = [
    { id: 'sub-1', memberId: 'mem-1', planId: 'plan-elite', planName: 'Elite', price: 349, durationDays: 30, startDate: subStartActive, endDate: calculateExpirationDate(subStartActive, 30) },
    { id: 'sub-2', memberId: 'mem-2', planId: 'plan-pro', planName: 'Pro', price: 219, durationDays: 30, startDate: subStartActive, endDate: calculateExpirationDate(subStartActive, 30) },
    { id: 'sub-3', memberId: 'mem-3', planId: 'plan-trimestru', planName: 'Pro Trimestrial', price: 589, durationDays: 90, startDate: shiftFromToday(-20), endDate: calculateExpirationDate(shiftFromToday(-20), 90) },
    { id: 'sub-4', memberId: 'mem-4', planId: 'plan-pro', planName: 'Pro', price: 219, durationDays: 30, startDate: shiftFromToday(-8), endDate: calculateExpirationDate(shiftFromToday(-8), 30) },
    { id: 'sub-5', memberId: 'mem-5', planId: 'plan-student', planName: 'Student', price: 99, durationDays: 30, startDate: shiftFromToday(-5), endDate: calculateExpirationDate(shiftFromToday(-5), 30) },
    { id: 'sub-6', memberId: 'mem-6', planId: 'plan-start', planName: 'Start', price: 149, durationDays: 30, startDate: subStartExpiring1, endDate: calculateExpirationDate(subStartExpiring1, 30) },
    { id: 'sub-7', memberId: 'mem-7', planId: 'plan-pro', planName: 'Pro', price: 219, durationDays: 30, startDate: subStartExpiring2, endDate: calculateExpirationDate(subStartExpiring2, 30) },
    { id: 'sub-8', memberId: 'mem-8', planId: 'plan-start', planName: 'Start', price: 149, durationDays: 30, startDate: subStartExpired, endDate: calculateExpirationDate(subStartExpired, 30) },
    { id: 'sub-9', memberId: 'mem-9', planId: 'plan-elite', planName: 'Elite', price: 349, durationDays: 30, startDate: subStartActive, endDate: calculateExpirationDate(subStartActive, 30) }
  ];

  const classes = [
    { id: 'cls-1', activity: 'Pilates Reformer', date: today, startTime: '18:00', duration: 55, instructorId: 'inst-3', capacity: 8, status: 'programata' },
    { id: 'cls-2', activity: 'HIIT Burn', date: today, startTime: '19:15', duration: 45, instructorId: 'inst-2', capacity: 12, status: 'programata' },
    { id: 'cls-3', activity: 'Forță & Tehnică', date: shiftFromToday(1), startTime: '08:30', duration: 60, instructorId: 'inst-1', capacity: 10, status: 'programata' },
    { id: 'cls-4', activity: 'Vinyasa Yoga', date: shiftFromToday(1), startTime: '18:30', duration: 60, instructorId: 'inst-3', capacity: 12, status: 'programata' },
    { id: 'cls-5', activity: 'Funcțional Circuit', date: shiftFromToday(2), startTime: '17:30', duration: 50, instructorId: 'inst-6', capacity: 6, status: 'programata' },
    { id: 'cls-6', activity: 'Spinning Interval', date: shiftFromToday(2), startTime: '19:00', duration: 45, instructorId: 'inst-2', capacity: 14, status: 'programata' },
    { id: 'cls-7', activity: 'Mobilitate & Postură', date: shiftFromToday(3), startTime: '10:00', duration: 50, instructorId: 'inst-5', capacity: 10, status: 'programata' },
    { id: 'cls-8', activity: 'Cardio Express', date: shiftFromToday(3), startTime: '18:00', duration: 40, instructorId: 'inst-2', capacity: 10, status: 'anulata' }
  ];

  const enrollments = [
    { id: 'enr-1', classId: 'cls-1', memberId: 'mem-1', enrolledAt: today },
    { id: 'enr-2', classId: 'cls-1', memberId: 'mem-3', enrolledAt: today },
    { id: 'enr-3', classId: 'cls-1', memberId: 'mem-5', enrolledAt: today },
    { id: 'enr-4', classId: 'cls-1', memberId: 'mem-9', enrolledAt: today },
    { id: 'enr-5', classId: 'cls-2', memberId: 'mem-2', enrolledAt: today },
    { id: 'enr-6', classId: 'cls-2', memberId: 'mem-4', enrolledAt: today },
    { id: 'enr-7', classId: 'cls-2', memberId: 'mem-6', enrolledAt: today },
    { id: 'enr-8', classId: 'cls-3', memberId: 'mem-1', enrolledAt: today },
    { id: 'enr-9', classId: 'cls-3', memberId: 'mem-2', enrolledAt: today },
    { id: 'enr-10', classId: 'cls-4', memberId: 'mem-3', enrolledAt: today },
    { id: 'enr-11', classId: 'cls-4', memberId: 'mem-7', enrolledAt: today },
    { id: 'enr-12', classId: 'cls-5', memberId: 'mem-1', enrolledAt: today },
    { id: 'enr-13', classId: 'cls-5', memberId: 'mem-2', enrolledAt: today },
    { id: 'enr-14', classId: 'cls-5', memberId: 'mem-3', enrolledAt: today },
    { id: 'enr-15', classId: 'cls-5', memberId: 'mem-4', enrolledAt: today },
    { id: 'enr-16', classId: 'cls-5', memberId: 'mem-5', enrolledAt: today },
    { id: 'enr-17', classId: 'cls-5', memberId: 'mem-9', enrolledAt: today },
    { id: 'enr-18', classId: 'cls-6', memberId: 'mem-4', enrolledAt: today },
    { id: 'enr-19', classId: 'cls-7', memberId: 'mem-9', enrolledAt: today }
  ];

  // Conturi demo de clienți (parolă demo: client2026)
  const clientAccounts = [
    {
      id: 'cli-1',
      memberId: 'mem-1',
      name: 'Maria Ionescu',
      email: 'maria.ionescu@exemplu.ro',
      phone: '0741 210 301',
      passwordHash: hashPassword('client2026'),
      createdAt: new Date().toISOString()
    },
    {
      id: 'cli-2',
      memberId: 'mem-10',
      name: 'Alexandru Toma',
      email: 'alex.toma@exemplu.ro',
      phone: '0745 000 110',
      passwordHash: hashPassword('client2026'),
      createdAt: new Date().toISOString()
    }
  ];

  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    planTypes,
    instructors,
    members,
    subscriptions,
    classes,
    enrollments,
    clientAccounts
  };
}

function loadDB() {
  ensureDataDir();
  if (!fs.existsSync(DB_PATH)) {
    const fresh = createSeedDB();
    saveDB(fresh);
    return fresh;
  }
  try {
    const raw = fs.readFileSync(DB_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed.clientAccounts)) parsed.clientAccounts = [];
    return parsed;
  } catch (e) {
    const fresh = createSeedDB();
    saveDB(fresh);
    return fresh;
  }
}

function saveDB(db) {
  ensureDataDir();
  db.updatedAt = new Date().toISOString();
  const tmp = DB_PATH + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tmp, DB_PATH);
  return db;
}

/* ---------- Utilitare HTTP ---------- */
function sendJSON(res, status, data, extraHeaders = {}) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders
  });
  res.end(body);
}

function readJSONBody(req, limitBytes = 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limitBytes) {
        reject(new Error('PAYLOAD_TOO_LARGE'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (!chunks.length) { resolve({}); return; }
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch (e) {
        reject(new Error('INVALID_JSON'));
      }
    });
    req.on('error', reject);
  });
}

function nextMemberCode(members) {
  let max = 110;
  members.forEach((m) => {
    const match = /^GF-(\d+)$/i.exec(String(m.code || ''));
    if (match) max = Math.max(max, Number(match[1]));
  });
  return `GF-${max + 1}`;
}

function sanitizeClient(account) {
  return {
    id: account.id,
    memberId: account.memberId,
    name: account.name,
    email: account.email,
    phone: account.phone || '',
    createdAt: account.createdAt
  };
}

function buildClientPayload(db, account) {
  const member = db.members.find((m) => m.id === account.memberId) || null;
  const subscriptions = db.subscriptions.filter((s) => s.memberId === account.memberId);
  const enrollments = db.enrollments.filter((e) => e.memberId === account.memberId);
  const enrollmentCounts = {};
  db.enrollments.forEach((e) => {
    enrollmentCounts[e.classId] = (enrollmentCounts[e.classId] || 0) + 1;
  });
  return {
    authenticated: true,
    client: sanitizeClient(account),
    member,
    subscriptions,
    enrollments,
    planTypes: db.planTypes,
    instructors: db.instructors,
    classes: db.classes,
    enrollmentCounts
  };
}

function getAuthenticatedClient(req, db) {
  const cookies = parseCookies(req);
  const sess = verifyToken(cookies.geofitt_client_sess);
  if (!sess || sess.role !== 'client') return null;
  return db.clientAccounts.find((c) => c.id === sess.sub) || null;
}

function getAuthenticatedAdmin(req) {
  const cookies = parseCookies(req);
  const sess = verifyToken(cookies.geofitt_admin_sess);
  return !!(sess && sess.role === 'admin');
}

/* ---------- Router API ---------- */
async function handleAPI(req, res, pathname) {
  const method = req.method || 'GET';

  if (pathname === '/api/health' && method === 'GET') {
    return sendJSON(res, 200, { ok: true, engine: 'node-json', version: 1 });
  }

  // Date publice (planuri, instructori, clase și contoare locuri — fără date personale)
  if (pathname === '/api/public/data' && method === 'GET') {
    const db = loadDB();
    const enrollmentCounts = {};
    db.enrollments.forEach((e) => {
      enrollmentCounts[e.classId] = (enrollmentCounts[e.classId] || 0) + 1;
    });
    return sendJSON(res, 200, {
      updatedAt: db.updatedAt,
      planTypes: db.planTypes,
      instructors: db.instructors,
      classes: db.classes,
      enrollmentCounts
    });
  }

  // ---- Autentificare & Cont Client ----
  if (pathname === '/api/client/register' && method === 'POST') {
    const body = await readJSONBody(req);
    const name = String(body.name || '').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const phone = String(body.phone || '').trim();
    const password = String(body.password || '');
    const gdpr = body.gdpr === true;

    if (name.length < 3) return sendJSON(res, 400, { ok: false, error: 'Numele complet trebuie să aibă cel puțin 3 caractere.' });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return sendJSON(res, 400, { ok: false, error: 'Introdu o adresă de email validă.' });
    if (phone.length < 6) return sendJSON(res, 400, { ok: false, error: 'Introdu un număr de telefon valid.' });
    if (password.length < 6) return sendJSON(res, 400, { ok: false, error: 'Parola trebuie să conțină cel puțin 6 caractere.' });
    if (!gdpr) return sendJSON(res, 400, { ok: false, error: 'Este necesar acordul pentru prelucrarea datelor personale.' });

    const db = loadDB();
    if (db.clientAccounts.some((c) => c.email.toLowerCase() === email)) {
      return sendJSON(res, 409, { ok: false, error: 'Există deja un cont creat cu această adresă de email. Autentifică-te.' });
    }

    // Dacă există deja un membru cu același email în evidența sălii, îl legăm; altfel creăm membru nou GF-xxx
    let member = db.members.find((m) => normText(m.contact) === email);
    if (!member) {
      member = {
        id: `mem-${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`,
        code: nextMemberCode(db.members),
        name,
        contact: phone || email,
        joinDate: todayISO()
      };
      db.members.push(member);
    }

    const account = {
      id: `cli-${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`,
      memberId: member.id,
      name,
      email,
      phone,
      passwordHash: hashPassword(password),
      createdAt: new Date().toISOString()
    };
    db.clientAccounts.push(account);
    saveDB(db);

    const token = signToken({ sub: account.id, role: 'client', exp: Date.now() + 7 * 86400000 });
    return sendJSON(
      res,
      201,
      { ok: true, message: `Cont creat cu succes! Codul tău de membru GeoFitt este ${member.code}.`, ...buildClientPayload(db, account) },
      { 'Set-Cookie': setCookieHeader('geofitt_client_sess', token) }
    );
  }

  if (pathname === '/api/client/login' && method === 'POST') {
    const body = await readJSONBody(req);
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');

    const db = loadDB();
    const account = db.clientAccounts.find((c) => c.email.toLowerCase() === email);
    if (!account || !verifyPassword(password, account.passwordHash)) {
      return sendJSON(res, 401, { ok: false, error: 'Email sau parolă incorectă.' });
    }

    const token = signToken({ sub: account.id, role: 'client', exp: Date.now() + 7 * 86400000 });
    return sendJSON(
      res,
      200,
      { ok: true, message: `Bine ai revenit, ${account.name}!`, ...buildClientPayload(db, account) },
      { 'Set-Cookie': setCookieHeader('geofitt_client_sess', token) }
    );
  }

  if (pathname === '/api/client/logout' && method === 'POST') {
    return sendJSON(res, 200, { ok: true }, { 'Set-Cookie': clearCookieHeader('geofitt_client_sess') });
  }

  if (pathname === '/api/client/me' && method === 'GET') {
    const db = loadDB();
    const account = getAuthenticatedClient(req, db);
    if (!account) return sendJSON(res, 200, { authenticated: false });
    return sendJSON(res, 200, buildClientPayload(db, account));
  }

  if (pathname === '/api/client/profile' && method === 'PUT') {
    const db = loadDB();
    const account = getAuthenticatedClient(req, db);
    if (!account) return sendJSON(res, 401, { ok: false, error: 'Autentificarea este necesară.' });

    const body = await readJSONBody(req);
    const name = String(body.name || '').trim();
    const phone = String(body.phone || '').trim();
    if (name.length < 3) return sendJSON(res, 400, { ok: false, error: 'Numele trebuie să aibă cel puțin 3 caractere.' });
    if (phone.length < 6) return sendJSON(res, 400, { ok: false, error: 'Telefonul trebuie să fie valid.' });

    account.name = name;
    account.phone = phone;
    const member = db.members.find((m) => m.id === account.memberId);
    if (member) {
      member.name = name;
      member.contact = phone;
    }
    saveDB(db);
    return sendJSON(res, 200, { ok: true, message: 'Datele de profil au fost actualizate.', ...buildClientPayload(db, account) });
  }

  if (pathname === '/api/client/subscribe' && method === 'POST') {
    const db = loadDB();
    const account = getAuthenticatedClient(req, db);
    if (!account) return sendJSON(res, 401, { ok: false, error: 'Autentificarea este necesară.' });

    const body = await readJSONBody(req);
    const plan = db.planTypes.find((p) => p.id === body.planId);
    if (!plan) return sendJSON(res, 404, { ok: false, error: 'Tipul de abonament selectat nu există.' });

    const startDate = todayISO();
    const endDate = calculateExpirationDate(startDate, plan.durationDays);
    const sub = {
      id: `sub-${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`,
      memberId: account.memberId,
      planId: plan.id,
      planName: plan.name,
      price: plan.price,
      durationDays: plan.durationDays,
      startDate,
      endDate
    };
    db.subscriptions.push(sub);
    saveDB(db);
    return sendJSON(res, 201, {
      ok: true,
      message: `Abonamentul „${plan.name}” (${plan.price} lei) a fost activat până la ${endDate}.`,
      ...buildClientPayload(db, account)
    });
  }

  if (pathname === '/api/client/enroll' && method === 'POST') {
    const db = loadDB();
    const account = getAuthenticatedClient(req, db);
    if (!account) return sendJSON(res, 401, { ok: false, error: 'Autentifică-te pentru a rezerva un loc.' });

    const body = await readJSONBody(req);
    const cls = db.classes.find((c) => c.id === body.classId);
    if (!cls) return sendJSON(res, 404, { ok: false, error: 'Clasa selectată nu există.' });
    if (cls.status === 'anulata') return sendJSON(res, 400, { ok: false, error: `Clasa „${cls.activity}” este anulată.` });

    const validSub = db.subscriptions.find(
      (s) => s.memberId === account.memberId && s.startDate <= cls.date && cls.date <= s.endDate
    );
    if (!validSub) {
      return sendJSON(res, 400, {
        ok: false,
        error: `Ai nevoie de un abonament valabil la data clasei (${cls.date}). Activează un abonament din panoul contului tău.`
      });
    }

    if (db.enrollments.some((e) => e.classId === cls.id && e.memberId === account.memberId)) {
      return sendJSON(res, 409, { ok: false, error: `Ești deja înscris la clasa „${cls.activity}”.` });
    }

    const occupied = db.enrollments.filter((e) => e.classId === cls.id).length;
    if (occupied >= cls.capacity) {
      return sendJSON(res, 400, { ok: false, error: `Clasa „${cls.activity}” este completă (${cls.capacity}/${cls.capacity}).` });
    }

    db.enrollments.push({
      id: `enr-${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`,
      classId: cls.id,
      memberId: account.memberId,
      enrolledAt: todayISO()
    });
    saveDB(db);
    return sendJSON(res, 201, {
      ok: true,
      message: `Loc rezervat la „${cls.activity}” (${cls.date}, ${cls.startTime}).`,
      ...buildClientPayload(db, account)
    });
  }

  if (pathname.startsWith('/api/client/enroll/') && method === 'DELETE') {
    const db = loadDB();
    const account = getAuthenticatedClient(req, db);
    if (!account) return sendJSON(res, 401, { ok: false, error: 'Autentificarea este necesară.' });

    const enrId = decodeURIComponent(pathname.slice('/api/client/enroll/'.length));
    const idx = db.enrollments.findIndex((e) => e.id === enrId && e.memberId === account.memberId);
    if (idx === -1) return sendJSON(res, 404, { ok: false, error: 'Rezervarea nu a fost găsită.' });

    db.enrollments.splice(idx, 1);
    saveDB(db);
    return sendJSON(res, 200, { ok: true, message: 'Rezervarea a fost anulată.', ...buildClientPayload(db, account) });
  }

  // ---- API Administrator (pentru sincronizarea admin.html <-> data/db.json) ----
  if (pathname === '/api/admin/login' && method === 'POST') {
    const body = await readJSONBody(req);
    if (String(body.user || '').trim() !== ADMIN_DEMO_USER || String(body.pass || '') !== ADMIN_DEMO_PASS) {
      return sendJSON(res, 401, { ok: false, error: 'Utilizator sau parolă incorectă.' });
    }
    const token = signToken({ sub: 'admin', role: 'admin', exp: Date.now() + 86400000 });
    return sendJSON(res, 200, { ok: true }, { 'Set-Cookie': setCookieHeader('geofitt_admin_sess', token, 86400) });
  }

  if (pathname === '/api/admin/logout' && method === 'POST') {
    return sendJSON(res, 200, { ok: true }, { 'Set-Cookie': clearCookieHeader('geofitt_admin_sess') });
  }

  if (pathname === '/api/admin/state' && method === 'GET') {
    if (!getAuthenticatedAdmin(req)) return sendJSON(res, 401, { ok: false, error: 'Neautorizat' });
    const db = loadDB();
    return sendJSON(res, 200, {
      version: db.version,
      updatedAt: db.updatedAt,
      planTypes: db.planTypes,
      instructors: db.instructors,
      members: db.members,
      subscriptions: db.subscriptions,
      classes: db.classes,
      enrollments: db.enrollments
    });
  }

  if (pathname === '/api/admin/state' && method === 'PUT') {
    if (!getAuthenticatedAdmin(req)) return sendJSON(res, 401, { ok: false, error: 'Neautorizat' });
    const body = await readJSONBody(req, 4 * 1024 * 1024);
    if (!body || !Array.isArray(body.members) || !Array.isArray(body.classes)) {
      return sendJSON(res, 400, { ok: false, error: 'Structură de date invalidă.' });
    }
    const db = loadDB();
    db.planTypes = body.planTypes || db.planTypes;
    db.instructors = body.instructors || db.instructors;
    db.members = body.members;
    db.subscriptions = body.subscriptions || [];
    db.classes = body.classes;
    db.enrollments = body.enrollments || [];
    saveDB(db);
    return sendJSON(res, 200, { ok: true, updatedAt: db.updatedAt });
  }

  if (pathname === '/api/admin/reset' && method === 'POST') {
    if (!getAuthenticatedAdmin(req)) return sendJSON(res, 401, { ok: false, error: 'Neautorizat' });
    const fresh = createSeedDB();
    saveDB(fresh);
    return sendJSON(res, 200, {
      ok: true,
      state: {
        version: fresh.version,
        updatedAt: fresh.updatedAt,
        planTypes: fresh.planTypes,
        instructors: fresh.instructors,
        members: fresh.members,
        subscriptions: fresh.subscriptions,
        classes: fresh.classes,
        enrollments: fresh.enrollments
      }
    });
  }

  return sendJSON(res, 404, { ok: false, error: 'Endpoint API inexistent.' });
}

/* ---------- Servire fișiere statice (cu Range pentru video) ---------- */
function serveStatic(req, res, pathname) {
  let cleanPath = decodeURIComponent(pathname);
  if (cleanPath === '/') cleanPath = '/index.html';

  // Blocăm accesul direct prin HTTP la fișierele interne ale serverului
  if (
    cleanPath.startsWith('/data/') ||
    cleanPath === '/data' ||
    cleanPath === '/server.js' ||
    cleanPath === '/package.json' ||
    cleanPath.startsWith('/.')
  ) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Acces interzis');
    return;
  }

  const resolved = path.resolve(ROOT_DIR, '.' + cleanPath);
  if (!resolved.startsWith(ROOT_DIR)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Acces interzis');
    return;
  }

  fs.stat(resolved, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Fișierul nu a fost găsit');
      return;
    }

    const ext = path.extname(resolved).toLowerCase();
    const mime = MIME_TYPES[ext] || 'application/octet-stream';
    const range = req.headers.range;

    if (range) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(range);
      if (match) {
        const start = match[1] ? parseInt(match[1], 10) : 0;
        const end = match[2] ? Math.min(parseInt(match[2], 10), stat.size - 1) : stat.size - 1;
        if (start <= end && start < stat.size) {
          res.writeHead(206, {
            'Content-Range': `bytes ${start}-${end}/${stat.size}`,
            'Accept-Ranges': 'bytes',
            'Content-Length': end - start + 1,
            'Content-Type': mime
          });
          fs.createReadStream(resolved, { start, end }).pipe(res);
          return;
        }
      }
    }

    res.writeHead(200, {
      'Content-Length': stat.size,
      'Content-Type': mime,
      'Accept-Ranges': 'bytes'
    });
    fs.createReadStream(resolved).pipe(res);
  });
}

/* ---------- Pornire server HTTP ---------- */
const server = http.createServer(async (req, res) => {
  try {
    const parsedUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const pathname = parsedUrl.pathname;

    if (pathname.startsWith('/api/')) {
      await handleAPI(req, res, pathname);
      return;
    }

    serveStatic(req, res, pathname);
  } catch (err) {
    if (err && err.message === 'INVALID_JSON') {
      sendJSON(res, 400, { ok: false, error: 'JSON invalid.' });
      return;
    }
    if (err && err.message === 'PAYLOAD_TOO_LARGE') {
      sendJSON(res, 413, { ok: false, error: 'Cererea depășește limita admisă.' });
      return;
    }
    console.error('[GeoFitt server error]', err);
    sendJSON(res, 500, { ok: false, error: 'Eroare internă de server.' });
  }
});

// Inițializăm data/db.json la pornire dacă nu există
loadDB();

server.listen(PORT, HOST, () => {
  console.log(`GeoFitt server pornit pe http://localhost:${PORT} (persistență JSON în data/db.json, fără SQL)`);
});
