// HTTP helpers: JSON envelopes, signed session cookies, CSRF/origin checks, rate limiting, validation.
import crypto from "node:crypto";

const SECRET = String(process.env.SESSION_SECRET || "").trim();
const SESSION_HOURS = 8;
const hits = new Map(); // best-effort per-instance rate limiting

export function send(res, status, body, extraHeaders = {}) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  for (const [k, v] of Object.entries(extraHeaders)) res.setHeader(k, v);
  res.end(JSON.stringify(body));
}
export const ok = (res, data, h) => send(res, 200, { ok: true, data, error: null }, h);
export const fail = (res, status, error, h) => send(res, status, { ok: false, data: null, error }, h);

export class HttpError extends Error {
  constructor(status, msg) { super(msg); this.status = status; }
}

/** Wrap a handler: method allow-list, CSRF protection, uniform errors (no stack traces to clients). */
export function handler(methods, fn) {
  return async (req, res) => {
    try {
      if (!methods.includes(req.method)) throw new HttpError(405, "Method not allowed");
      if (req.method !== "GET") {
        const origin = req.headers.origin;
        const host = req.headers["x-forwarded-host"] || req.headers.host;
        if (!origin || new URL(origin).host !== host) throw new HttpError(403, "Cross-origin request blocked");
        if (req.headers["x-requested-with"] !== "PathBridge") throw new HttpError(403, "Missing CSRF header");
      }
      if (!SECRET || SECRET.length < 32) throw new Error("SESSION_SECRET not configured");
      await fn(req, res);
    } catch (e) {
      if (e instanceof HttpError) return fail(res, e.status, e.message);
      console.error("API error:", req.url, e.message);
      return fail(res, 500, "Something went wrong. Please try again.");
    }
  };
}

// ---- sessions (HMAC-signed, HttpOnly, Secure, SameSite=Strict) ----
const sign = (data) => crypto.createHmac("sha256", SECRET).update(data).digest("base64url");
export const ROLES = ["user", "organization"];
export function setSession(res, id, role = "user") {
  const payload = Buffer.from(JSON.stringify({ sid: id, role, exp: Date.now() + SESSION_HOURS * 3600e3 })).toString("base64url");
  res.setHeader("Set-Cookie", `pb_session=${payload}.${sign(payload)}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${SESSION_HOURS * 3600}`);
}
export function clearSession(res) {
  res.setHeader("Set-Cookie", "pb_session=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0");
}
export function session(req) {
  const m = /(?:^|;\s*)pb_session=([^;]+)/.exec(req.headers.cookie || "");
  if (!m) return null;
  const [payload, sig] = m[1].split(".");
  if (!payload || !sig) return null;
  const expected = sign(payload);
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    const s = JSON.parse(Buffer.from(payload, "base64url").toString());
    const role = s.role || "user";
    const okId = role === "organization" ? /^ORG-[A-Z0-9-]{3,24}$/.test(s.sid) : /^STU-[A-Z0-9-]{3,24}$/.test(s.sid);
    return s.exp > Date.now() && ROLES.includes(role) && okId ? { id: s.sid, role } : null;
  } catch { return null; }
}
/** Require a signed-in account with the given role (role-based access control). Returns the account id. */
export function requireUser(req, role = "user") {
  const s = session(req);
  if (!s) throw new HttpError(401, "Please sign in to continue.");
  if (role && s.role !== role) throw new HttpError(403, "Your account type cannot access this resource.");
  return s.id;
}

export function rateLimit(req, bucket, limit = 10, windowMs = 5 * 60e3) {
  const ip = (req.headers["x-forwarded-for"] || "").split(",")[0].trim() || "unknown";
  const key = `${bucket}:${ip}`;
  const now = Date.now();
  const arr = (hits.get(key) || []).filter((t) => now - t < windowMs);
  if (arr.length >= limit) throw new HttpError(429, "Too many attempts. Please wait a few minutes and try again.");
  arr.push(now);
  hits.set(key, arr);
}

// ---- passwords: PBKDF2-SHA256, same format as the Python app (interoperable accounts) ----
const ITER = 310000;
export function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const dk = crypto.pbkdf2Sync(pw, salt, ITER, 32, "sha256");
  return `pbkdf2_sha256$${ITER}$${salt.toString("base64")}$${dk.toString("base64")}`;
}
export function verifyPassword(pw, stored) {
  try {
    const [algo, iters, salt, hash] = String(stored).split("$");
    if (algo !== "pbkdf2_sha256") return false;
    const expected = Buffer.from(hash, "base64");
    const dk = crypto.pbkdf2Sync(pw, Buffer.from(salt, "base64"), parseInt(iters, 10), expected.length, "sha256");
    return crypto.timingSafeEqual(dk, expected);
  } catch { return false; }
}
export const newId = (p) => `${p}-${crypto.randomBytes(6).toString("hex").toUpperCase()}`;

// ---- validation ----
export const clean = (v, max) => String(v ?? "").replace(/[\u0000-\u0008\u000b-\u001f\u007f<>]/g, " ").trim().slice(0, max);
export const cleanCsv = (v) => [...new Set(String(v ?? "").split(",").map((x) => clean(x, 60)).filter(Boolean))].join(",").slice(0, 2000);
export const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,190}\.[A-Za-z]{2,24}$/;
export const OPP_RE = /^[A-Z]{2,4}-[A-Z0-9-]{3,24}$/;
export const STATUSES = ["Saved", "Applied", "In Progress", "Interview", "Accepted", "Rejected", "Expired"];
export const APPLIED_STATES = ["Applied", "In Progress", "Interview", "Accepted", "Rejected"];
export const PASSWORD_RULE = (pw) => typeof pw === "string" && pw.length >= 8 && pw.length <= 128 && /[A-Za-z]/.test(pw) && /\d/.test(pw);
export const httpsUrl = (u) => { try { const x = new URL(String(u || "").trim()); return x.protocol === "https:" && x.hostname.includes(".") ? x.href.slice(0, 500) : null; } catch { return null; } };
export function body(req) {
  const b = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
  if (typeof b !== "object" || Array.isArray(b)) throw new HttpError(400, "Invalid JSON body");
  return b;
}
