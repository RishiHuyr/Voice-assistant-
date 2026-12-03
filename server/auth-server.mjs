import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, 'data');
const USERS_FILE = path.join(DATA_DIR, 'users.json');
const SECRET_FILE = path.join(DATA_DIR, '.session_secret');
const PORT = Number(process.env.AUTH_PORT || 4000);
const FIREBASE_DB_URL = 'https://orvya-voice-assistant-default-rtdb.firebaseio.com';
const COOKIE_NAME = 'orvya_session';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

fs.mkdirSync(DATA_DIR, { recursive: true });

function getSessionSecret() {
  if (process.env.AUTH_SECRET) return process.env.AUTH_SECRET;
  if (fs.existsSync(SECRET_FILE)) return fs.readFileSync(SECRET_FILE, 'utf8').trim();
  const secret = crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(SECRET_FILE, secret, 'utf8');
  return secret;
}

const SESSION_SECRET = getSessionSecret();

function readUsers() {
  try {
    if (!fs.existsSync(USERS_FILE)) return {};
    return JSON.parse(fs.readFileSync(USERS_FILE, 'utf8'));
  } catch {
    return {};
  }
}

function writeUsers(users) {
  fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2), 'utf8');
}

function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  const [salt, expectedHex] = String(stored || '').split(':');
  if (!salt || !expectedHex) return false;
  const actualBuf = crypto.scryptSync(password, salt, 64);
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (actualBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

function signToken(payload) {
  const data = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(data).digest('base64url');
  return `${data}.${sig}`;
}

function verifyToken(token) {
  if (!token || !token.includes('.')) return null;
  const [data, sig] = token.split('.');
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(data).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
    if (!parsed.exp || Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

function parseCookies(req) {
  const header = req.headers.cookie || '';
  const out = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return out;
}

function getAuthenticatedUser(req) {
  const cookies = parseCookies(req);
  const session = verifyToken(cookies[COOKIE_NAME]);
  if (!session?.email) return null;
  const users = readUsers();
  const user = users[session.email];
  if (!user) return null;
  return { name: user.name, email: user.email, createdAt: user.createdAt };
}

function userKey(email) {
  return email.toLowerCase().replace(/[^a-z0-9_-]/g, '_');
}

function sendJson(res, status, data, extraHeaders = {}) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    ...extraHeaders,
  });
  res.end(JSON.stringify(data));
}

function setSessionCookie(res, user) {
  const token = signToken({
    email: user.email,
    name: user.name,
    exp: Date.now() + SESSION_TTL_MS,
  });
  const maxAge = Math.floor(SESSION_TTL_MS / 1000);
  res.setHeader(
    'Set-Cookie',
    `${COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAge}`
  );
}

function clearSessionCookie(res) {
  res.setHeader(
    'Set-Cookie',
    `${COOKIE_NAME}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`
  );
}

async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString('utf8');
  return raw ? JSON.parse(raw) : {};
}

async function mirrorUserToFirebase(user) {
  try {
    await fetch(`${FIREBASE_DB_URL}/users/${encodeURIComponent(userKey(user.email))}.json`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: user.name,
        email: user.email,
        createdAt: user.createdAt,
        lastLoginAt: new Date().toISOString(),
      }),
    });
  } catch {
    // non-blocking Firebase mirror
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://localhost:${PORT}`);
  const pathname = url.pathname;

  try {
    if (req.method === 'POST' && pathname === '/api/auth/signup') {
      const body = await readBody(req);
      const name = String(body.name || '').trim();
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');
      const confirmPassword = String(body.confirmPassword || '');

      if (name.length < 2) {
        return sendJson(res, 400, { error: 'Full name must be at least 2 characters.' });
      }
      if (!/^\S+@\S+\.\S+$/.test(email)) {
        return sendJson(res, 400, { error: 'Please enter a valid email address.' });
      }
      if (password.length < 6) {
        return sendJson(res, 400, { error: 'Password must be at least 6 characters.' });
      }
      if (password !== confirmPassword) {
        return sendJson(res, 400, { error: 'Passwords do not match.' });
      }

      const users = readUsers();
      if (users[email]) {
        return sendJson(res, 409, { error: 'An account with this email already exists.' });
      }

      const newUser = {
        name,
        email,
        passwordHash: hashPassword(password),
        createdAt: new Date().toISOString(),
      };
      users[email] = newUser;
      writeUsers(users);
      mirrorUserToFirebase(newUser);
      setSessionCookie(res, newUser);
      return sendJson(res, 201, {
        user: { name: newUser.name, email: newUser.email, createdAt: newUser.createdAt },
      });
    }

    if (req.method === 'POST' && pathname === '/api/auth/login') {
      const body = await readBody(req);
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');

      if (!/^\S+@\S+\.\S+$/.test(email) || !password) {
        return sendJson(res, 400, { error: 'Email and password are required.' });
      }

      const users = readUsers();
      const user = users[email];
      if (!user || !verifyPassword(password, user.passwordHash)) {
        return sendJson(res, 401, { error: 'Invalid email or password.' });
      }

      mirrorUserToFirebase(user);
      setSessionCookie(res, user);
      return sendJson(res, 200, {
        user: { name: user.name, email: user.email, createdAt: user.createdAt },
      });
    }

    if (req.method === 'GET' && pathname === '/api/auth/me') {
      const user = getAuthenticatedUser(req);
      if (!user) return sendJson(res, 401, { error: 'Unauthorized' });
      return sendJson(res, 200, { user });
    }

    if (req.method === 'POST' && pathname === '/api/auth/logout') {
      clearSessionCookie(res);
      return sendJson(res, 200, { ok: true });
    }

    // Protected submission routes: enforce authentication on the backend
    if (pathname.startsWith('/api/submissions')) {
      const user = getAuthenticatedUser(req);
      if (!user) {
        return sendJson(res, 401, { error: 'Authentication required.' });
      }
      const uKey = userKey(user.email);

      if (req.method === 'GET' && pathname === '/api/submissions') {
        const fbRes = await fetch(`${FIREBASE_DB_URL}/submissions/${encodeURIComponent(uKey)}.json`);
        if (!fbRes.ok) {
          return sendJson(res, 502, { error: `Firebase HTTP ${fbRes.status}` });
        }
        const data = await fbRes.json();
        const items = data
          ? Object.values(data)
              .filter((item) => item && item.refId && item.id)
              .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
          : [];
        return sendJson(res, 200, { items });
      }

      if (req.method === 'PUT' && pathname.startsWith('/api/submissions/')) {
        const refId = decodeURIComponent(pathname.replace('/api/submissions/', ''));
        const body = await readBody(req);
        const fbRes = await fetch(
          `${FIREBASE_DB_URL}/submissions/${encodeURIComponent(uKey)}/${encodeURIComponent(refId)}.json`,
          {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ...body, ownerEmail: user.email }),
          }
        );
        if (!fbRes.ok) {
          return sendJson(res, 502, { error: `Firebase HTTP ${fbRes.status}` });
        }
        return sendJson(res, 200, { ok: true });
      }

      if (req.method === 'DELETE' && pathname.startsWith('/api/submissions/')) {
        const refId = decodeURIComponent(pathname.replace('/api/submissions/', ''));
        const fbRes = await fetch(
          `${FIREBASE_DB_URL}/submissions/${encodeURIComponent(uKey)}/${encodeURIComponent(refId)}.json`,
          { method: 'DELETE' }
        );
        return sendJson(res, fbRes.ok ? 200 : 502, { ok: fbRes.ok });
      }

      if (req.method === 'DELETE' && pathname === '/api/submissions') {
        const fbRes = await fetch(
          `${FIREBASE_DB_URL}/submissions/${encodeURIComponent(uKey)}.json`,
          { method: 'DELETE' }
        );
        return sendJson(res, fbRes.ok ? 200 : 502, { ok: fbRes.ok });
      }
    }

    return sendJson(res, 404, { error: 'Not found' });
  } catch (err) {
    return sendJson(res, 500, { error: err instanceof Error ? err.message : 'Server error' });
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Orvya auth server running on http://127.0.0.1:${PORT}`);
});
