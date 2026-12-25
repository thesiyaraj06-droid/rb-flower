const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DATA_DIR = path.join(__dirname, '..', 'data');
const ADMIN_FILE = path.join(DATA_DIR, 'admin.json');
const SESSIONS_FILE = path.join(DATA_DIR, 'sessions.json');
const COOKIE_NAME = 'mb_session';
const SESSION_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const MAX_LOGIN_ATTEMPTS = 10;

const loginAttempts = new Map();

function ensureDir() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
}

function atomicWrite(filePath, data) {
  ensureDir();
  const tmp = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmp, filePath);
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash };
}

function verifyPassword(password, salt, expectedHash) {
  if (typeof password !== 'string' || !salt || !expectedHash) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expectedBuf = Buffer.from(expectedHash, 'hex');
  if (derived.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(derived, expectedBuf);
}

function getAdmin() {
  if (!fs.existsSync(ADMIN_FILE)) {
    // Optional environment-driven initialization for automated deployments
    if (process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD && process.env.ADMIN_PASSWORD.length >= 8) {
      const { salt, hash } = hashPassword(process.env.ADMIN_PASSWORD);
      const admin = {
        email: String(process.env.ADMIN_EMAIL).trim().toLowerCase(),
        name: process.env.ADMIN_NAME || 'RB Flower Admin',
        salt,
        hash,
        createdAt: new Date().toISOString()
      };
      atomicWrite(ADMIN_FILE, admin);
      return admin;
    }
    return null;
  }
  try {
    return JSON.parse(fs.readFileSync(ADMIN_FILE, 'utf8'));
  } catch {
    return null;
  }
}

function setAdmin({ email, name, password }) {
  const { salt, hash } = hashPassword(password);
  const admin = {
    email: String(email).trim().toLowerCase(),
    name: String(name || 'RB Flower Admin').trim().slice(0, 80),
    salt,
    hash,
    updatedAt: new Date().toISOString()
  };
  atomicWrite(ADMIN_FILE, admin);
  return { email: admin.email, name: admin.name };
}

function readSessions() {
  try {
    if (!fs.existsSync(SESSIONS_FILE)) return {};
    const parsed = JSON.parse(fs.readFileSync(SESSIONS_FILE, 'utf8'));
    const now = Date.now();
    const active = {};
    for (const [token, info] of Object.entries(parsed)) {
      if (info && info.expiresAt > now) active[token] = info;
    }
    return active;
  } catch {
    return {};
  }
}

function writeSessions(sessions) {
  atomicWrite(SESSIONS_FILE, sessions);
}

function parseCookies(header) {
  const out = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = decodeURIComponent(part.slice(idx + 1).trim());
    out[key] = val;
  }
  return out;
}

function createSession(admin) {
  const token = crypto.randomBytes(32).toString('hex');
  const sessions = readSessions();
  sessions[token] = {
    email: admin.email,
    name: admin.name,
    createdAt: Date.now(),
    expiresAt: Date.now() + SESSION_TTL_MS
  };
  writeSessions(sessions);
  return token;
}

function getSessionFromReq(req) {
  const cookies = parseCookies(req.headers.cookie);
  const token = cookies[COOKIE_NAME];
  if (!token) return null;
  const sessions = readSessions();
  const sess = sessions[token];
  if (!sess) return null;
  if (sess.expiresAt <= Date.now()) {
    delete sessions[token];
    writeSessions(sessions);
    return null;
  }
  return { token, ...sess };
}

function destroySession(req) {
  const cookies = parseCookies(req.headers.cookie);
  const token = cookies[COOKIE_NAME];
  if (!token) return;
  const sessions = readSessions();
  if (sessions[token]) {
    delete sessions[token];
    writeSessions(sessions);
  }
}

function destroyAllSessionsExcept(keepToken) {
  const sessions = readSessions();
  const next = {};
  if (keepToken && sessions[keepToken]) next[keepToken] = sessions[keepToken];
  writeSessions(next);
}

function setSessionCookie(req, res, token) {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const attrs = [
    `${COOKIE_NAME}=${encodeURIComponent(token)}`,
    'HttpOnly',
    'SameSite=Lax',
    'Path=/',
    `Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`
  ];
  if (isHttps) attrs.push('Secure');
  res.setHeader('Set-Cookie', attrs.join('; '));
}

function clearSessionCookie(res) {
  res.setHeader('Set-Cookie', `${COOKIE_NAME}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`);
}

function checkRateLimit(ip) {
  const now = Date.now();
  const entry = loginAttempts.get(ip) || { count: 0, firstAt: now };
  if (now - entry.firstAt > LOGIN_WINDOW_MS) {
    loginAttempts.set(ip, { count: 0, firstAt: now });
    return { allowed: true };
  }
  if (entry.count >= MAX_LOGIN_ATTEMPTS) {
    const retrySec = Math.ceil((LOGIN_WINDOW_MS - (now - entry.firstAt)) / 1000);
    return { allowed: false, retrySec };
  }
  return { allowed: true };
}

function recordFailedLogin(ip) {
  const now = Date.now();
  const entry = loginAttempts.get(ip) || { count: 0, firstAt: now };
  if (now - entry.firstAt > LOGIN_WINDOW_MS) {
    loginAttempts.set(ip, { count: 1, firstAt: now });
  } else {
    entry.count += 1;
    loginAttempts.set(ip, entry);
  }
}

function clearFailedLogins(ip) {
  loginAttempts.delete(ip);
}

function requireAuth(req, res, next) {
  const session = getSessionFromReq(req);
  if (!session) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  req.adminSession = session;
  return next();
}

module.exports = {
  getAdmin,
  setAdmin,
  verifyPassword,
  createSession,
  getSessionFromReq,
  destroySession,
  destroyAllSessionsExcept,
  setSessionCookie,
  clearSessionCookie,
  checkRateLimit,
  recordFailedLogin,
  clearFailedLogins,
  requireAuth
};
