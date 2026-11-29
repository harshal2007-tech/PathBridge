import { handler, ok, body, rateLimit, setSession, clearSession, session, hashPassword, verifyPassword, newId,
  clean, EMAIL_RE, HttpError } from "./_lib/http.js";
import { sql, FQ } from "./_lib/sf.js";

const GENERIC = "Incorrect email or password.";
const DUMMY = hashPassword("timing-equalizer-0");

export default handler(["GET", "POST"], async (req, res) => {
  const action = String(req.query.action || "");
  if (req.method === "GET" && action === "me") {
    const sid = session(req);
    if (!sid) return ok(res, { signedIn: false });
    const r = await sql(`SELECT FULL_NAME, EMAIL FROM ${FQ}.STUDENTS WHERE STUDENT_ID = ?`, [sid]);
    return ok(res, r[0] ? { signedIn: true, name: r[0].FULL_NAME, email: r[0].EMAIL } : { signedIn: false });
  }
  if (req.method !== "POST") throw new HttpError(405, "Method not allowed");

  if (action === "logout") { clearSession(res); return ok(res, { signedIn: false }); }

  const b = body(req);
  const email = String(b.email || "").trim().toLowerCase();
  const password = String(b.password || "");

  if (action === "register") {
    rateLimit(req, "register", 5);
    const name = clean(b.name, 120);
    if (name.length < 2) throw new HttpError(400, "Enter your full name.");
    if (!EMAIL_RE.test(email)) throw new HttpError(400, "Enter a valid email address.");
    if (password.length < 8 || password.length > 128 || !/[A-Za-z]/.test(password) || !/\d/.test(password))
      throw new HttpError(400, "Password must be 8-128 characters with letters and numbers.");
    const exists = await sql(`SELECT 1 FROM ${FQ}.STUDENT_ACCOUNTS WHERE LOGIN = ?`, [email]);
    if (exists.length) throw new HttpError(409, "An account with this email already exists. Please sign in.");
    const sid = newId("STU");
    await sql(`INSERT INTO ${FQ}.STUDENTS (STUDENT_ID, FULL_NAME, EMAIL, EDUCATION_LEVEL, GRADUATION_YEAR, EDUCATION_YEAR)
               VALUES (?, ?, ?, 'Undergraduate', ?, 1)`, [sid, name, email, new Date().getFullYear() + 2]);
    await sql(`INSERT INTO ${FQ}.STUDENT_ACCOUNTS (ACCOUNT_ID, LOGIN, AUTH_PROVIDER, PASSWORD_HASH, STUDENT_ID)
               VALUES (?, ?, 'password', ?, ?)`, [newId("ACC"), email, hashPassword(password), sid]);
    setSession(res, sid);
    return ok(res, { signedIn: true, name, email });
  }

  if (action === "login") {
    rateLimit(req, "login", 10);
    if (!EMAIL_RE.test(email)) throw new HttpError(401, GENERIC);
    const rows = await sql(`SELECT STUDENT_ID, PASSWORD_HASH, FAILED_ATTEMPTS,
        IFF(LOCKED_UNTIL > CURRENT_TIMESTAMP()::TIMESTAMP_NTZ, TRUE, FALSE) AS LOCKED
        FROM ${FQ}.STUDENT_ACCOUNTS WHERE LOGIN = ? AND AUTH_PROVIDER = 'password'`, [email]);
    const acc = rows[0];
    if (!acc) { verifyPassword(password, DUMMY); throw new HttpError(401, GENERIC); }
    if (acc.LOCKED === "true") throw new HttpError(429, "Too many failed attempts. Try again in a few minutes.");
    if (!verifyPassword(password, acc.PASSWORD_HASH)) {
      await sql(`UPDATE ${FQ}.STUDENT_ACCOUNTS SET FAILED_ATTEMPTS = FAILED_ATTEMPTS + 1,
          LOCKED_UNTIL = IFF(FAILED_ATTEMPTS + 1 >= 5, DATEADD(minute, 15, CURRENT_TIMESTAMP())::TIMESTAMP_NTZ, NULL)
          WHERE LOGIN = ?`, [email]);
      throw new HttpError(401, GENERIC);
    }
    await sql(`UPDATE ${FQ}.STUDENT_ACCOUNTS SET FAILED_ATTEMPTS = 0, LOCKED_UNTIL = NULL, LAST_LOGIN_AT = CURRENT_TIMESTAMP()
               WHERE LOGIN = ?`, [email]);
    setSession(res, acc.STUDENT_ID);
    const p = await sql(`SELECT FULL_NAME FROM ${FQ}.STUDENTS WHERE STUDENT_ID = ?`, [acc.STUDENT_ID]);
    return ok(res, { signedIn: true, name: p[0]?.FULL_NAME, email });
  }
  throw new HttpError(400, "Unknown action");
});
