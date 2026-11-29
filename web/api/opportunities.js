import { handler, ok, HttpError, OPP_RE } from "./_lib/http.js";
import { sql, FQ } from "./_lib/sf.js";

let cache = { at: 0, rows: [] };
const TTL = 10 * 60e3;
// "Tech Opportunities": listings across categories whose skills, tags or title are technology-focused.
const TECH_RE = /\b(software|developer|engineer(ing)?|python|java(script)?|react|node|web|app|ai|ml|machine learning|data|cloud|devops|cyber ?security|blockchain|web3|iot|robotics|sql|full ?stack|frontend|backend|programming|coding|tech)\b/i;
export const isTech = (o) => TECH_RE.test([o.TITLE, o.REQUIRED_SKILLS, o.TAGS, o.THEMES].join(" "));

/** Open, real (non-demo) listings from Snowflake, cached per function instance for 10 minutes. */
export async function openListings() {
  if (Date.now() - cache.at < TTL && cache.rows.length) return cache.rows;
  const rows = await sql(`SELECT OPPORTUNITY_ID, TITLE, ORGANIZATION, CATEGORY, DESCRIPTION, LOCATION, MODE,
      TO_VARCHAR(DEADLINE, 'YYYY-MM-DD') AS DEADLINE, STIPEND, REQUIRED_SKILLS, TAGS, ELIGIBLE_EDUCATION, MIN_CGPA,
      MIN_GRAD_YEAR, MAX_GRAD_YEAR, ELIGIBILITY_TEXT, THEMES, TEAM_SIZE, APPLY_URL, SOURCE_NAME, SOURCE_URL,
      TO_VARCHAR(LAST_CHECKED_AT, 'YYYY-MM-DD') AS LAST_CHECKED_AT, TO_VARCHAR(COLLECTED_AT, 'YYYY-MM-DD HH24:MI') AS COLLECTED_AT, VERIFICATION
    FROM ${FQ}.OPPORTUNITIES
    WHERE IS_DEMO_DATA = FALSE AND DEADLINE >= CURRENT_DATE() AND STARTSWITH(APPLY_URL, 'https://')
    ORDER BY DEADLINE, TITLE`);
  cache = { at: Date.now(), rows };
  return rows;
}

export default handler(["GET"], async (req, res) => {
  const q = req.query;
  const rows = await openListings();
  if (q.id) {
    const id = String(q.id);
    if (!OPP_RE.test(id)) throw new HttpError(400, "Invalid opportunity id.");
    const o = rows.find((r) => r.OPPORTUNITY_ID === id);
    if (!o) throw new HttpError(404, "Opportunity not found or closed.");
    return ok(res, o);
  }
  const words = String(q.q || "").toLowerCase().slice(0, 120).split(/\s+/).filter(Boolean);
  const cat = String(q.category || ""), mode = String(q.mode || "");
  const loc = String(q.location || "").toLowerCase().slice(0, 60), edu = String(q.education || "");
  const within = [7, 30, 90].includes(+q.deadline) ? +q.deadline : 0;
  const limitDate = within ? new Date(Date.now() + within * 864e5).toISOString().slice(0, 10) : "";
  const page = Math.max(1, parseInt(q.page, 10) || 1);
  const size = Math.min(50, Math.max(1, parseInt(q.pageSize, 10) || 12));
  let out = rows.filter((o) =>
    (!cat || o.CATEGORY === cat || (cat === "Certifications" && o.CATEGORY === "Courses and Certifications") || (cat === "Tech Opportunities" && isTech(o))) &&
    (!mode || o.MODE === mode) &&
    (!loc || String(o.LOCATION || "").toLowerCase().includes(loc)) &&
    (!edu || !o.ELIGIBLE_EDUCATION || o.ELIGIBLE_EDUCATION.split(",").map((s) => s.trim()).includes(edu)) &&
    (!limitDate || o.DEADLINE <= limitDate) &&
    words.every((w) => [o.TITLE, o.ORGANIZATION, o.DESCRIPTION, o.REQUIRED_SKILLS, o.TAGS, o.LOCATION].join(" ").toLowerCase().includes(w)));
  if (q.sort === "late") out = [...out].reverse();
  if (q.sort === "new") out = [...out].sort((a, b) => String(b.COLLECTED_AT).localeCompare(String(a.COLLECTED_AT)));
  const counts = {};
  rows.forEach((o) => { counts[o.CATEGORY] = (counts[o.CATEGORY] || 0) + 1; });
  return ok(res, {
    total: out.length, page, pageSize: size, items: out.slice((page - 1) * size, page * size),
    stats: { open: rows.length, organizations: new Set(rows.map((o) => o.ORGANIZATION)).size, byCategory: counts, tech: rows.filter(isTech).length,
      sources: [...new Set(rows.map((o) => o.SOURCE_NAME))] },
  }, { "Cache-Control": "public, max-age=60, s-maxage=300" });
});
