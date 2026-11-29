import { handler, ok, requireUser, body, clean, cleanCsv, HttpError } from "./_lib/http.js";
import { sql, FQ } from "./_lib/sf.js";

const EDU = ["High School", "Undergraduate", "Postgraduate", "Graduate"];
const COLS = `STUDENT_ID, FULL_NAME, EMAIL, PHONE, BIO, EDUCATION_LEVEL, FIELD_OF_STUDY, INSTITUTION, GRADUATION_YEAR, CGPA, LOCATION,
  SKILLS, INTERESTS, CAREER_GOAL, DEGREE, BRANCH, EDUCATION_YEAR, PREFERENCES, RESUME_NAME,
  TO_VARCHAR(RESUME_UPLOADED_AT, 'YYYY-MM-DD') AS RESUME_UPLOADED_AT, TO_VARCHAR(AVATAR_UPDATED_AT, 'YYYYMMDDHH24MISS') AS AVATAR_VERSION`;
const CATS = ["Scholarships", "Internships", "Jobs", "Fellowships", "Hackathons", "Competitions", "Events", "Research Opportunities"];
export const DEFAULT_PREFS = { preferredCategories: [], deadlineWindowDays: 14, deadlineAlerts: true, hideExpired: false };

export function parsePrefs(raw) {
  let p = {};
  try { p = JSON.parse(raw || "{}"); } catch { /* fall back to defaults */ }
  return {
    preferredCategories: Array.isArray(p.preferredCategories) ? p.preferredCategories.filter((c) => CATS.includes(c)) : [],
    deadlineWindowDays: [7, 14, 30].includes(p.deadlineWindowDays) ? p.deadlineWindowDays : 14,
    deadlineAlerts: p.deadlineAlerts !== false,
    hideExpired: p.hideExpired === true,
  };
}

export async function getProfile(sid) {
  const rows = await sql(`SELECT ${COLS} FROM ${FQ}.STUDENTS WHERE STUDENT_ID = ?`, [sid]);
  if (!rows[0]) throw new HttpError(404, "Profile not found.");
  const r = rows[0];
  for (const k of ["GRADUATION_YEAR", "EDUCATION_YEAR"]) r[k] = r[k] == null ? null : parseInt(r[k], 10);
  r.CGPA = r.CGPA == null ? null : parseFloat(r.CGPA);
  r.PREFERENCES = parsePrefs(r.PREFERENCES);
  return r;
}

export default handler(["GET", "PUT"], async (req, res) => {
  const sid = requireUser(req, "user");
  if (req.method === "GET") return ok(res, await getProfile(sid));
  const b = body(req);

  if (req.query.section === "preferences") {
    const prefs = parsePrefs(JSON.stringify(b));
    await sql(`UPDATE ${FQ}.STUDENTS SET PREFERENCES = ?, UPDATED_AT = CURRENT_TIMESTAMP() WHERE STUDENT_ID = ?`, [JSON.stringify(prefs), sid]);
    return ok(res, await getProfile(sid));
  }

  const name = clean(b.FULL_NAME, 120);
  if (name.length < 2) throw new HttpError(400, "Full name is required.");
  const edu = b.EDUCATION_LEVEL || "Undergraduate";
  if (!EDU.includes(edu)) throw new HttpError(400, "Invalid education level.");
  const gy = parseInt(b.GRADUATION_YEAR, 10), yr = parseInt(b.EDUCATION_YEAR || 1, 10);
  const cgpa = b.CGPA === "" || b.CGPA == null ? null : Number(b.CGPA);
  const phone = clean(b.PHONE, 20);
  if (!(gy >= 2000 && gy <= 2040)) throw new HttpError(400, "Graduation year must be between 2000 and 2040.");
  if (!(yr >= 1 && yr <= 6)) throw new HttpError(400, "Year of study must be between 1 and 6.");
  if (cgpa !== null && !(cgpa >= 0 && cgpa <= 10)) throw new HttpError(400, "CGPA must be between 0 and 10.");
  if (phone && !/^\+?[0-9 ()-]{7,20}$/.test(phone)) throw new HttpError(400, "Enter a valid phone number.");
  const branch = clean(b.BRANCH, 120);
  await sql(
    `UPDATE ${FQ}.STUDENTS SET FULL_NAME = ?, PHONE = ?, BIO = ?, EDUCATION_LEVEL = ?, FIELD_OF_STUDY = ?, BRANCH = ?, DEGREE = ?,
       EDUCATION_YEAR = ?, INSTITUTION = ?, GRADUATION_YEAR = ?, CGPA = ?, LOCATION = ?, SKILLS = ?, INTERESTS = ?, CAREER_GOAL = ?,
       UPDATED_AT = CURRENT_TIMESTAMP() WHERE STUDENT_ID = ?`,
    [name, phone, clean(b.BIO, 600), edu, branch, branch, clean(b.DEGREE, 80), yr, clean(b.INSTITUTION, 200), gy, cgpa,
      clean(b.LOCATION, 120), cleanCsv(b.SKILLS), cleanCsv(b.INTERESTS), clean(b.CAREER_GOAL, 500), sid]);
  return ok(res, await getProfile(sid));
});
