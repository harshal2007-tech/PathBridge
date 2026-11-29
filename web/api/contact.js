// Contact requests to the PathBridge administrator. Stored in CONTACT_MESSAGES (admin reads via ADMIN_INBOX view).
import { handler, ok, body, clean, newId, session, EMAIL_RE, HttpError, rateLimit } from "./_lib/http.js";
import { sql, FQ } from "./_lib/sf.js";

export default handler(["GET", "POST"], async (req, res) => {
  const s = session(req);
  if (req.method === "GET") {
    if (!s) throw new HttpError(401, "Please sign in to continue.");
    const rows = await sql(`SELECT MESSAGE_ID, SUBJECT, MESSAGE, DETAILS, STATUS, TO_VARCHAR(CREATED_AT, 'YYYY-MM-DD HH24:MI') AS CREATED_AT
        FROM ${FQ}.CONTACT_MESSAGES WHERE SENDER_ID = ? ORDER BY CREATED_AT DESC LIMIT 50`, [s.id]);
    return ok(res, rows);
  }
  rateLimit(req, "contact", 5, 30 * 60e3);
  const b = body(req);
  const email = String(b.email || "").trim().toLowerCase();
  const subject = clean(b.subject, 150), message = clean(b.message, 4000);
  if (!EMAIL_RE.test(email)) throw new HttpError(400, "Enter a valid contact email.");
  if (subject.length < 3) throw new HttpError(400, "Subject is required.");
  if (message.length < 10) throw new HttpError(400, "Message must be at least 10 characters.");
  const id = newId("MSG");
  await sql(`INSERT INTO ${FQ}.CONTACT_MESSAGES (MESSAGE_ID, SENDER_ID, SENDER_ROLE, ORG_NAME, CONTACT_EMAIL, SUBJECT, MESSAGE, DETAILS)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, s?.id || null, s?.role || "guest", clean(b.name, 160), email, subject, message, clean(b.details, 2000)]);
  return ok(res, { messageId: id, status: "New" });
});
