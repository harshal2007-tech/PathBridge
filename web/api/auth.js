import crypto from "node:crypto";
import { handler, ok, body, rateLimit, setSession, clearSession, session, requireUser, hashPassword, verifyPassword, newId,
  clean, EMAIL_RE, PASSWORD_RULE, ROLES, HttpError } from "./_lib/http.js";
import { sql, FQ } from "./_lib/sf.js";

const GENERIC = "Incorrect email or password.";
const PW_MSG = "Password must be 8-128 characters and include letters and numbers.";
const DUMMY = hashPassword("timing-equalizer-0");
// Recovery codes replace emailed reset links (no email provider configured). Shown once, stored only as a hash.
const newRecoveryCode = () => crypto.randomBytes(10).toString("hex").toUpperCase().match(/.{4}/g).join("-");
const normCode = (c) => String(c || "").toUpperCase().replace(/[^A-F0-9]/g, "").match(/.{1,4}/g)?.join("-") || "";

async function displayName(id, role) {
  const r = role === "organization"
    ? await sql(`SELECT NAME AS N FROM ${FQ}.ORGANIZATIONS WHERE ORG_ID = ?`, [id])
    : await sql(`SELECT FULL_NAME AS N FROM ${FQ}.STUDENTS WHERE STUDENT_ID = ?`, [id]);
  return r[0]?.N || null;
}
async function accountByEmail(email) {
  const rows = await sql(`SELECT ACCOUNT_ID, STUDENT_ID, PASSWORD_HASH, RECOVERY_HASH, COALESCE(ROLE, 'user') AS ROLE,
      IFF(LOCKED_UNTIL > CURRENT_TIMESTAMP()::TIMESTAMP_NTZ, TRUE, FALSE) AS LOCKED
      FROM ${FQ}.STUDENT_ACCOUNTS WHERE LOGIN = ? AND AUTH_PROVIDER = 'password'`, [email]);
  return rows[0] || null;
}

export default handler(["GET", "POST"], async (req, res) => {
  const action = String(req.query.action || "");
  if (req.method === "GET" && action === "me") {
    const s = session(req);
    if (!s) return ok(res, { signedIn: false });
    const name = await displayName(s.id, s.role);
    if (!name) { clearSession(res); return ok(res, { signedIn: false }); }
    const em = await sql(`SELECT LOGIN FROM ${FQ}.STUDENT_ACCOUNTS WHERE STUDENT_ID = ?`, [s.id]);
    return ok(res, { signedIn: true, role: s.role, name, email: em[0]?.LOGIN });
  }
  if (req.method !== "POST") throw new HttpError(405, "Method not allowed");
  if (action === "logout") { clearSession(res); return ok(res, { signedIn: false }); }

  const b = body(req);
  const email = String(b.email || "").trim().toLowerCase();
  const password = String(b.password || "");

  if (action === "register") {
    rateLimit(req, "register", 5);
    const role = ROLES.includes(b.role) ? b.role : "user";
    const name = clean(b.name, 120);
    if (name.length < 2) throw new HttpError(400, role === "organization" ? "Enter your organization name." : "Enter your full name.");
    if (!EMAIL_RE.test(email)) throw new HttpError(400, "Enter a valid email address.");
    if (!PASSWORD_RULE(password)) throw new HttpError(400, PW_MSG);
    if (await accountByEmail(email)) throw new HttpError(409, "An account with this email already exists. Please sign in.");
    const id = newId(role === "organization" ? "ORG" : "STU");
    if (role === "organization") {
      await sql(`INSERT INTO ${FQ}.ORGANIZATIONS (ORG_ID, NAME, EMAIL, CONTACT_PERSON) VALUES (?, ?, ?, ?)`,
        [id, name, email, clean(b.contactPerson, 120)]);
    } else {
      await sql(`INSERT INTO ${FQ}.STUDENTS (STUDENT_ID, FULL_NAME, EMAIL, EDUCATION_LEVEL, GRADUATION_YEAR, EDUCATION_YEAR)
                 VALUES (?, ?, ?, 'Undergraduate', ?, 1)`, [id, name, email, new Date().getFullYear() + 2]);
    }
    const code = newRecoveryCode();
    await sql(`INSERT INTO ${FQ}.STUDENT_ACCOUNTS (ACCOUNT_ID, LOGIN, AUTH_PROVIDER, PASSWORD_HASH, STUDENT_ID, ROLE, RECOVERY_HASH)
               VALUES (?, ?, 'password', ?, ?, ?, ?)`, [newId("ACC"), email, hashPassword(password), id, role, hashPassword(code)]);
    setSession(res, id, role);
    return ok(res, { signedIn: true, role, name, email, recoveryCode: code });
  }

  if (action === "login") {
    rateLimit(req, "login", 10);
    if (!EMAIL_RE.test(email)) throw new HttpError(401, GENERIC);
    const acc = await accountByEmail(email);
    if (!acc) { verifyPassword(password, DUMMY); throw new HttpError(401, GENERIC); }
    if (acc.LOCKED === "true") throw new HttpError(429, "Too many failed attempts. Try again in 15 minutes.");
    if (!verifyPassword(password, acc.PASSWORD_HASH)) {
      await sql(`UPDATE ${FQ}.STUDENT_ACCOUNTS SET FAILED_ATTEMPTS = COALESCE(FAILED_ATTEMPTS, 0) + 1,
          LOCKED_UNTIL = IFF(COALESCE(FAILED_ATTEMPTS, 0) + 1 >= 5, DATEADD(minute, 15, CURRENT_TIMESTAMP())::TIMESTAMP_NTZ, NULL)
          WHERE LOGIN = ?`, [email]);
      throw new HttpError(401, GENERIC);
    }
    await sql(`UPDATE ${FQ}.STUDENT_ACCOUNTS SET FAILED_ATTEMPTS = 0, LOCKED_UNTIL = NULL, LAST_LOGIN_AT = CURRENT_TIMESTAMP() WHERE LOGIN = ?`, [email]);
    setSession(res, acc.STUDENT_ID, acc.ROLE);
    return ok(res, { signedIn: true, role: acc.ROLE, name: await displayName(acc.STUDENT_ID, acc.ROLE), email });
  }

  if (action === "verify-recovery" || action === "reset") {
    rateLimit(req, "recovery", 6, 15 * 60e3);
    const code = normCode(b.recoveryCode);
    const acc = EMAIL_RE.test(email) ? await accountByEmail(email) : null;
    const valid = acc && acc.RECOVERY_HASH ? verifyPassword(code, acc.RECOVERY_HASH) : (verifyPassword(code, DUMMY), false);
    if (!valid) throw new HttpError(400, "That email and recovery code don't match.");
    if (action === "verify-recovery") return ok(res, { valid: true });
    const np = String(b.newPassword || "");
    if (!PASSWORD_RULE(np)) throw new HttpError(400, PW_MSG);
    const next = newRecoveryCode();
    await sql(`UPDATE ${FQ}.STUDENT_ACCOUNTS SET PASSWORD_HASH = ?, RECOVERY_HASH = ?, FAILED_ATTEMPTS = 0, LOCKED_UNTIL = NULL,
               PASSWORD_CHANGED_AT = CURRENT_TIMESTAMP() WHERE LOGIN = ?`, [hashPassword(np), hashPassword(next), email]);
    clearSession(res);
    return ok(res, { reset: true, recoveryCode: next });
  }

  if (action === "change-password" || action === "new-recovery-code") {
    const s = session(req);
    if (!s) throw new HttpError(401, "Please sign in to continue.");
    requireUser(req, s.role);
    rateLimit(req, "change-password", 8);
    const acc = (await sql(`SELECT LOGIN, PASSWORD_HASH FROM ${FQ}.STUDENT_ACCOUNTS WHERE STUDENT_ID = ?`, [s.id]))[0];
    if (!acc || !verifyPassword(String(b.currentPassword || ""), acc.PASSWORD_HASH)) throw new HttpError(400, "Current password is incorrect.");
    const next = newRecoveryCode();
    if (action === "new-recovery-code") {
      await sql(`UPDATE ${FQ}.STUDENT_ACCOUNTS SET RECOVERY_HASH = ? WHERE STUDENT_ID = ?`, [hashPassword(next), s.id]);
      return ok(res, { recoveryCode: next });
    }
    const np = String(b.newPassword || "");
    if (!PASSWORD_RULE(np)) throw new HttpError(400, PW_MSG);
    if (np === b.currentPassword) throw new HttpError(400, "New password must be different from the current one.");
    await sql(`UPDATE ${FQ}.STUDENT_ACCOUNTS SET PASSWORD_HASH = ?, PASSWORD_CHANGED_AT = CURRENT_TIMESTAMP() WHERE STUDENT_ID = ?`,
      [hashPassword(np), s.id]);
    setSession(res, s.id, s.role);
    return ok(res, { changed: true });
  }
  throw new HttpError(400, "Unknown action");
});
