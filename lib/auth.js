import { createHash, randomBytes, randomUUID, scryptSync, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { tmpdir } from "node:os";

// Accounts + per-user synced data, stored in one JSON file on the server.
// The file is created next to the server (data/fable-users.json), or under
// the OS temp dir on Vercel where the project filesystem is read-only, and can be
// overridden with FABLE_DATA_FILE. Passwords are hashed with scrypt; sessions
// are opaque random tokens kept in memory (and hashed at rest in the file).

const onVercel = Boolean(process.env.VERCEL);
const DATA_FILE = resolve(
  process.env.FABLE_DATA_FILE ||
    (onVercel ? `${tmpdir()}/fable-users.json` : "data/fable-users.json"),
);
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 30; // 30 days
const COOKIE = "fable_session";
const loginAttempts = new Map(); // email -> { count, until } (best-effort, in-memory)
const MAX_BODY_BYTES = 2 * 1024 * 1024; // 2 MB of user data per save
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

let db = null;
let writeChain = Promise.resolve();

const blankDb = () => ({ users: {}, sessions: {} });

async function loadDb() {
  if (db) return db;
  try {
    const raw = await readFile(DATA_FILE, "utf8");
    const parsed = JSON.parse(raw);
    db = parsed && typeof parsed === "object" ? { ...blankDb(), ...parsed } : blankDb();
  } catch {
    db = blankDb();
  }
  if (!db.users || typeof db.users !== "object") db.users = {};
  if (!db.sessions || typeof db.sessions !== "object") db.sessions = {};
  return db;
}

function persist() {
  // Serialize writes so concurrent saves never interleave the file.
  writeChain = writeChain.then(async () => {
    const snapshot = JSON.stringify(db, null, 2);
    await mkdir(dirname(DATA_FILE), { recursive: true });
    const tmp = `${DATA_FILE}.${process.pid}.tmp`;
    await writeFile(tmp, snapshot, { mode: 0o600 });
    await rename(tmp, DATA_FILE);
  }).catch(() => { /* disk full / read-only fs: keep serving from memory */ });
  return writeChain;
}

const normalizeEmail = (v) => typeof v === "string" ? v.trim().toLowerCase() : "";
const hashPassword = (password, salt) => scryptSync(password, salt, 64).toString("hex");
const hashToken = (token) => createHash("sha256").update(token).digest("hex");

function publicUser(user) {
  return { id: user.id, email: user.email, name: user.name || "", created_at: user.created_at };
}

function newSession(userId) {
  const token = randomBytes(32).toString("base64url");
  db.sessions[hashToken(token)] = { userId, expires: Date.now() + SESSION_TTL_MS };
  return token;
}

function bearerToken(req) {
  const header = req.headers?.authorization || "";
  const m = String(header).match(/^Bearer\s+(.+)$/i);
  if (m) return m[1].trim();
  const cookie = String(req.headers?.cookie || "");
  const cm = cookie.match(new RegExp(`${COOKIE}=([^;]+)`));
  return cm ? decodeURIComponent(cm[1]) : "";
}
function sessionCookie(req, token) {
  const secure = String(req.headers?.["x-forwarded-proto"] || "").includes("https") || String(req.headers?.host || "").includes("vercel");
  return `${COOKIE}=${encodeURIComponent(token)}; HttpOnly; Path=/; Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}; SameSite=Lax${secure ? "; Secure" : ""}`;
}
function clearCookie() { return `${COOKIE}=; HttpOnly; Path=/; Max-Age=0; SameSite=Lax`; }

async function currentUser(req) {
  await loadDb();
  const token = bearerToken(req);
  if (!token) return null;
  const session = db.sessions[hashToken(token)];
  if (!session) return null;
  if (session.expires < Date.now()) { delete db.sessions[hashToken(token)]; persist(); return null; }
  return db.users[session.userId] ?? null;
}

async function readJsonBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) { const err = new Error("payload_too_large"); err.status = 413; throw err; }
    chunks.push(chunk);
  }
  const text = Buffer.concat(chunks).toString("utf8");
  if (!text.trim()) return {};
  try { return JSON.parse(text); } catch { const err = new Error("invalid_json"); err.status = 400; throw err; }
}

function sendJson(res, status, body, extraHeaders = {}) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...extraHeaders });
  res.end(JSON.stringify(body));
}

const isObject = (v) => !!v && typeof v === "object" && !Array.isArray(v);
const validData = (d) => isObject(d) && isObject(d.titles) && isObject(d.episodes) && Array.isArray(d.runs) && isObject(d.profile);

// Returns true when the request was an /api/auth/* route and has been handled.
export async function handleAuth(req, res, pathname) {
  if (!pathname.startsWith("/api/auth")) return false;
  await loadDb();

  try {
    if (pathname === "/api/auth/register" && req.method === "POST") {
      const body = await readJsonBody(req);
      const email = normalizeEmail(body.email);
      const password = typeof body.password === "string" ? body.password : "";
      const name = typeof body.name === "string" ? body.name.trim().slice(0, 60) : "";
      if (!EMAIL_RE.test(email)) return sendJson(res, 400, { error: "invalid_email" }), true;
      if (password.length < 8) return sendJson(res, 400, { error: "password_too_short" }), true;
      const existing = Object.values(db.users).find(u => u.email === email);
      if (existing) return sendJson(res, 409, { error: "email_taken" }), true;
      const salt = randomBytes(16).toString("hex");
      const user = {
        id: randomUUID(), email, name,
        salt, password_hash: hashPassword(password, salt),
        created_at: new Date().toISOString(),
        data: isObject(body.data) ? body.data : null,
        activity: isObject(body.activity) ? body.activity : null,
        updated_at: new Date().toISOString(),
      };
      db.users[user.id] = user;
      const token = newSession(user.id);
      await persist();
      return sendJson(res, 201, { token, user: publicUser(user), data: user.data, activity: user.activity }, { "Set-Cookie": sessionCookie(req, token) }), true;
    }

    if (pathname === "/api/auth/login" && req.method === "POST") {
      const body = await readJsonBody(req);
      const email = normalizeEmail(body.email);
      const password = typeof body.password === "string" ? body.password : "";
      const attempts = loginAttempts.get(email);
      if (attempts && attempts.until > Date.now() && attempts.count >= 8) return sendJson(res, 429, { error: "too_many_attempts" }), true;
      const user = Object.values(db.users).find(u => u.email === email);
      // Hash anyway so unknown emails take a similar path (best-effort timing).
      const candidate = hashPassword(password, user?.salt || "0".repeat(32));
      const ok = !!user && candidate.length === user.password_hash.length &&
        timingSafeEqual(Buffer.from(candidate, "hex"), Buffer.from(user.password_hash, "hex"));
      if (!ok) {
        const prev = loginAttempts.get(email) || { count: 0, until: 0 };
        loginAttempts.set(email, { count: prev.until > Date.now() ? prev.count + 1 : 1, until: Date.now() + 10 * 60 * 1000 });
        return sendJson(res, 401, { error: "invalid_credentials" }), true;
      }
      loginAttempts.delete(email);
      const token = newSession(user.id);
      await persist();
      return sendJson(res, 200, { token, user: publicUser(user), data: user.data, activity: user.activity }, { "Set-Cookie": sessionCookie(req, token) }), true;
    }

    if (pathname === "/api/auth/me" && req.method === "GET") {
      const user = await currentUser(req);
      if (!user) return sendJson(res, 401, { error: "unauthorized" }), true;
      return sendJson(res, 200, { user: publicUser(user), data: user.data, activity: user.activity }), true;
    }

    if (pathname === "/api/auth/data" && req.method === "PUT") {
      const user = await currentUser(req);
      if (!user) return sendJson(res, 401, { error: "unauthorized" }), true;
      const body = await readJsonBody(req);
      if (!validData(body.data)) return sendJson(res, 400, { error: "invalid_data" }), true;
      user.data = body.data;
      user.activity = isObject(body.activity) ? body.activity : user.activity;
      user.updated_at = new Date().toISOString();
      await persist();
      return sendJson(res, 200, { ok: true, updated_at: user.updated_at }), true;
    }

    if (pathname === "/api/auth/logout" && req.method === "POST") {
      const token = bearerToken(req);
      if (token) delete db.sessions[hashToken(token)];
      await persist();
      return sendJson(res, 200, { ok: true }, { "Set-Cookie": clearCookie() }), true;
    }

    sendJson(res, 404, { error: "not_found" });
    return true;
  } catch (err) {
    sendJson(res, err.status || 500, { error: err.message === "payload_too_large" ? "payload_too_large" : err.message === "invalid_json" ? "invalid_json" : "server_error" });
    return true;
  }
}
