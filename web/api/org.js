// Organization panel API. Every route requires an ORGANIZATION session; students get 403.
import { handler, ok, requireUser, body, clean, newId, httpsUrl, EMAIL_RE, HttpError, rateLimit } from "./_lib/http.js";
import { sql, FQ } from "./_lib/sf.js";

export const ORG_CATEGORIES = ["Scholarships", "Internships", "Jobs", "Hackathons", "Events", "Competitions", "Fellowships", "Research Opportunities"];
const MODES = ["Online", "Onsite", "Hybrid"];

async function orgProfile(oid) {
  const r = (await sql(`SELECT ORG_ID, NAME, EMAIL, WEBSITE, DESCRIPTION, CONTACT_PERSON, LOCATION,
      TO_VARCHAR(LOGO_UPDATED_AT, 'YYYYMMDDHH24MISS') AS LOGO_VERSION FROM ${FQ}.ORGANIZATIONS WHERE ORG_ID = ?`, [oid]))[0];
  if (!r) throw new HttpError(404, "Organization not found.");
  return r;
}
const submissions = (oid) => sql(`SELECT SUBMISSION_ID, TITLE, CATEGORY, DESCRIPTION, ELIGIBILITY, LOCATION, MODE,
    TO_VARCHAR(DEADLINE, 'YYYY-MM-DD') AS DEADLINE, APPLY_URL, CONTACT_INFO, STATUS, REVIEW_NOTES,
    TO_VARCHAR(CREATED_AT, 'YYYY-MM-DD') AS CREATED_AT FROM ${FQ}.ORG_SUBMISSIONS WHERE ORG_ID = ? ORDER BY CREATED_AT DESC`, [oid]);

export default handler(["GET", "POST", "PUT"], async (req, res) => {
  const oid = requireUser(req, "organization");
  const section = String(req.query.section || "overview");

  if (section === "overview" && req.method === "GET") {
    const [p, subs, msgs] = await Promise.all([orgProfile(oid), submissions(oid),
      sql(`SELECT COUNT(*) AS N FROM ${FQ}.CONTACT_MESSAGES WHERE SENDER_ID = ?`, [oid])]);
    const count = (s) => subs.filter((x) => x.STATUS === s).length;
    const fields = ["NAME", "EMAIL", "WEBSITE", "DESCRIPTION", "CONTACT_PERSON", "LOCATION"].filter((k) => p[k]).length + (p.LOGO_VERSION ? 1 : 0);
    return ok(res, { profile: p, completion: Math.round((fields / 7) * 100),
      stats: { total: subs.length, pending: count("Pending Review"), approved: count("Approved"), rejected: count("Rejected"), messages: parseInt(msgs[0].N, 10) },
      recent: subs.slice(0, 5) });
  }
  if (section === "profile") {
    if (req.method === "GET") return ok(res, await orgProfile(oid));
    if (req.method !== "PUT") throw new HttpError(405, "Method not allowed");
    const b = body(req);
    const name = clean(b.NAME, 160), email = String(b.EMAIL || "").trim().toLowerCase();
    if (name.length < 2) throw new HttpError(400, "Organization name is required.");
    if (!EMAIL_RE.test(email)) throw new HttpError(400, "Enter a valid organization email.");
    const site = b.WEBSITE ? httpsUrl(b.WEBSITE) : null;
    if (b.WEBSITE && !site) throw new HttpError(400, "Website must be a valid https:// URL.");
    await sql(`UPDATE ${FQ}.ORGANIZATIONS SET NAME = ?, EMAIL = ?, WEBSITE = ?, DESCRIPTION = ?, CONTACT_PERSON = ?, LOCATION = ?,
        UPDATED_AT = CURRENT_TIMESTAMP() WHERE ORG_ID = ?`,
      [name, email, site, clean(b.DESCRIPTION, 1500), clean(b.CONTACT_PERSON, 120), clean(b.LOCATION, 120), oid]);
    return ok(res, await orgProfile(oid));
  }
  if (section === "submissions") {
    if (req.method === "GET") return ok(res, await submissions(oid));
    if (req.method !== "POST") throw new HttpError(405, "Method not allowed");
    rateLimit(req, "submit", 15, 60 * 60e3);
    const b = body(req);
    const title = clean(b.title, 200), cat = String(b.category || ""), desc = clean(b.description, 4000);
    const url = httpsUrl(b.applyUrl), deadline = String(b.deadline || "");
    const mode = MODES.includes(b.mode) ? b.mode : "Online";
    if (title.length < 5) throw new HttpError(400, "Title must be at least 5 characters.");
    if (!ORG_CATEGORIES.includes(cat)) throw new HttpError(400, "Choose a valid category.");
    if (desc.length < 30) throw new HttpError(400, "Description must be at least 30 characters.");
    if (!url) throw new HttpError(400, "Official application URL must be a valid https:// link.");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(deadline) || deadline < new Date().toISOString().slice(0, 10) || deadline > "2030-12-31")
      throw new HttpError(400, "Deadline must be a future date.");
    const contact = clean(b.contactInfo, 300);
    if (contact.length < 5) throw new HttpError(400, "Add contact information (email or phone).");
    const sidNew = newId("SUB");
    // Stored as Pending Review; never published automatically.
    await sql(`INSERT INTO ${FQ}.ORG_SUBMISSIONS (SUBMISSION_ID, ORG_ID, TITLE, CATEGORY, DESCRIPTION, ELIGIBILITY, LOCATION, MODE, DEADLINE,
        APPLY_URL, CONTACT_INFO, STATUS) VALUES (?, ?, ?, ?, ?, ?, ?, ?, TO_DATE(?), ?, ?, 'Pending Review')`,
      [sidNew, oid, title, cat, desc, clean(b.eligibility, 1000), clean(b.location, 120), mode, deadline, url, contact]);
    return ok(res, { submissionId: sidNew, status: "Pending Review" });
  }
  throw new HttpError(400, "Unknown section");
});
