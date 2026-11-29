import { handler, ok, requireUser, body, clean, cleanCsv, HttpError } from "./_lib/http.js";
import { sql, FQ } from "./_lib/sf.js";

const EDU = ["High School", "Undergraduate", "Postgraduate", "Graduate"];
const COLS = "STUDENT_ID, FULL_NAME, EMAIL, EDUCATION_LEVEL, FIELD_OF_STUDY, INSTITUTION, GRADUATION_YEAR, CGPA, LOCATION, SKILLS, INTERESTS, CAREER_GOAL, DEGREE, BRANCH, EDUCATION_YEAR";

export async function getProfile(sid) {
  const rows = await sql(`SELECT ${COLS} FROM ${FQ}.STUDENTS WHERE STUDENT_ID = ?`, [sid]);
  if (!rows[0]) throw new HttpError(404, "Profile not found.");
  const r = rows[0];
  for (const k of ["GRADUATION_YEAR", "EDUCATION_YEAR"]) r[k] = r[k] == null ? null : parseInt(r[k], 10);
  r.CGPA = r.CGPA == null ? null : parseFloat(r.CGPA);
  return r;
}

export default handler(["GET", "PUT"], async (req, res) => {
  const sid = requireUser(req);
  if (req.method === "GET") return ok(res, await getProfile(sid));
  const b = body(req);
  const name = clean(b.FULL_NAME, 120);
  if (name.length < 2) throw new HttpError(400, "Full name is required.");
  const edu = b.EDUCATION_LEVEL || "Undergraduate";
  if (!EDU.includes(edu)) throw new HttpError(400, "Invalid education level.");
  const gy = parseInt(b.GRADUATION_YEAR, 10), yr = parseInt(b.EDUCATION_YEAR || 1, 10);
  const cgpa = b.CGPA === "" || b.CGPA == null ? null : Number(b.CGPA);
  if (!(gy >= 2000 && gy <= 2040)) throw new HttpError(400, "Graduation year must be between 2000 and 2040.");
  if (!(yr >= 1 && yr <= 6)) throw new HttpError(400, "Year of study must be between 1 and 6.");
  if (cgpa !== null && !(cgpa >= 0 && cgpa <= 10)) throw new HttpError(400, "CGPA must be between 0 and 10.");
  const branch = clean(b.BRANCH, 120);
  await sql(
    `UPDATE ${FQ}.STUDENTS SET FULL_NAME = ?, EDUCATION_LEVEL = ?, FIELD_OF_STUDY = ?, BRANCH = ?, DEGREE = ?, EDUCATION_YEAR = ?,
       INSTITUTION = ?, GRADUATION_YEAR = ?, CGPA = ?, LOCATION = ?, SKILLS = ?, INTERESTS = ?, CAREER_GOAL = ?,
       UPDATED_AT = CURRENT_TIMESTAMP() WHERE STUDENT_ID = ?`,
    [name, edu, branch, branch, clean(b.DEGREE, 80), yr, clean(b.INSTITUTION, 200), gy, cgpa, clean(b.LOCATION, 120),
      cleanCsv(b.SKILLS), cleanCsv(b.INTERESTS), clean(b.CAREER_GOAL, 500), sid]);
  return ok(res, await getProfile(sid));
});
