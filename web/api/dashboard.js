import { handler, ok, requireUser, STATUSES } from "./_lib/http.js";
import { sql, FQ } from "./_lib/sf.js";
import { openListings } from "./opportunities.js";
import { getProfile } from "./profile.js";

const split = (v) => String(v || "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
const tokens = (t) => new Set(String(t || "").toLowerCase().match(/[a-z0-9+#]{2,}/g) || []);

/** Explainable match score (same weights as the Python engine): skills 40, interests 25, goal 15, eligibility 20. */
export function score(p, o) {
  const reasons = [];
  const req = split(o.REQUIRED_SKILLS), have = new Set(split(p.SKILLS));
  const overlap = req.filter((s) => have.has(s));
  const sSkill = req.length ? overlap.length / req.length : 0.6;
  if (overlap.length) reasons.push(`Matches your skills: ${overlap.slice(0, 3).join(", ")}`);
  const tags = split(o.TAGS || o.THEMES), ints = split(p.INTERESTS);
  const direct = tags.filter((t) => ints.includes(t));
  const sInt = tags.length && ints.length ? Math.min(1, direct.length / Math.min(tags.length, ints.length)) : 0;
  if (direct.length) reasons.push(`Aligned with your interests: ${direct.slice(0, 2).join(", ")}`);
  const goal = tokens(`${p.CAREER_GOAL} ${p.BRANCH}`), opp = tokens(`${o.TITLE} ${o.DESCRIPTION} ${o.TAGS} ${o.REQUIRED_SKILLS}`);
  const hits = [...goal].filter((t) => opp.has(t) && t.length > 3).length;
  const sGoal = Math.min(1, hits / 3);
  if (hits) reasons.push("Supports your career goal");
  const edu = split(o.ELIGIBLE_EDUCATION);
  const checks = [];
  if (edu.length) checks.push({ label: "Education level", passed: edu.includes(String(p.EDUCATION_LEVEL || "").toLowerCase()),
    detail: `You: ${p.EDUCATION_LEVEL || "not set"} | Accepted: ${o.ELIGIBLE_EDUCATION}` });
  if (o.MIN_CGPA) checks.push({ label: "Minimum CGPA", passed: p.CGPA != null && p.CGPA >= +o.MIN_CGPA, detail: `You: ${p.CGPA ?? "not set"} | Required: ${o.MIN_CGPA}` });
  if (o.MIN_GRAD_YEAR || o.MAX_GRAD_YEAR) checks.push({ label: "Graduation year",
    passed: p.GRADUATION_YEAR && (!o.MIN_GRAD_YEAR || p.GRADUATION_YEAR >= +o.MIN_GRAD_YEAR) && (!o.MAX_GRAD_YEAR || p.GRADUATION_YEAR <= +o.MAX_GRAD_YEAR),
    detail: `You: ${p.GRADUATION_YEAR || "not set"} | Window: ${o.MIN_GRAD_YEAR || "any"}-${o.MAX_GRAD_YEAR || "any"}` });
  if (req.length) checks.push({ label: "Skills coverage (advisory)", passed: sSkill >= 0.5, advisory: true,
    detail: `${overlap.length}/${req.length} matched${req.length > overlap.length ? " | Build: " + req.filter((s) => !have.has(s)).join(", ") : ""}` });
  const hard = checks.filter((c) => !c.advisory);
  const eligible = hard.every((c) => c.passed);
  let total = 40 * sSkill + 25 * sInt + 15 * sGoal + 20 * (hard.length ? hard.filter((c) => c.passed).length / hard.length : 1);
  if (!eligible) total *= 0.6;
  return { match: Math.round(Math.min(100, total)), reasons: reasons.slice(0, 3), eligible, checks };
}

export default handler(["GET"], async (req, res) => {
  const sid = requireUser(req);
  const [profile, listings, saved, apps] = await Promise.all([
    getProfile(sid), openListings(),
    sql(`SELECT OPPORTUNITY_ID FROM ${FQ}.SAVED_OPPORTUNITIES WHERE STUDENT_ID = ?`, [sid]),
    sql(`SELECT STATUS, OPPORTUNITY_ID FROM ${FQ}.APPLICATIONS WHERE STUDENT_ID = ?`, [sid]),
  ]);
  const scored = listings.map((o) => ({ ...o, ...score(profile, o) }));
  const recs = scored.filter((o) => o.eligible).sort((a, b) => b.match - a.match || a.DEADLINE.localeCompare(b.DEADLINE));
  const in7 = new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10);
  const tracked = new Set([...saved, ...apps].map((r) => r.OPPORTUNITY_ID));
  const filled = ["FULL_NAME", "INSTITUTION", "DEGREE", "BRANCH", "GRADUATION_YEAR", "CGPA", "LOCATION", "SKILLS", "INTERESTS", "CAREER_GOAL"]
    .filter((k) => profile[k] !== null && profile[k] !== "" && profile[k] !== undefined).length;
  return ok(res, {
    profile: { name: profile.FULL_NAME, institution: profile.INSTITUTION, goal: profile.CAREER_GOAL, completion: Math.round(filled * 10) },
    stats: {
      matches: recs.length, open: listings.length, closingThisWeek: recs.filter((o) => o.DEADLINE <= in7).length,
      saved: saved.length, applications: apps.length,
      byStatus: Object.fromEntries(STATUSES.map((s) => [s, apps.filter((a) => a.STATUS === s).length])),
    },
    recommended: recs.slice(0, 6),
    deadlines: scored.filter((o) => tracked.has(o.OPPORTUNITY_ID) || recs.slice(0, 8).includes(o))
      .sort((a, b) => a.DEADLINE.localeCompare(b.DEADLINE)).slice(0, 6),
    eligibility: Object.fromEntries(scored.map((o) => [o.OPPORTUNITY_ID, { match: o.match, eligible: o.eligible, checks: o.checks, reasons: o.reasons }])),
  });
});
