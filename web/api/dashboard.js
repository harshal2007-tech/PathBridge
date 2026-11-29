import { handler, ok, requireUser, STATUSES } from "./_lib/http.js";
import { openListings } from "./opportunities.js";
import { trackerRows } from "./tracker.js";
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
  const sid = requireUser(req, "user");
  const [profile, listings, tracker] = await Promise.all([getProfile(sid), openListings(), trackerRows(sid)]);
  const prefs = profile.PREFERENCES;
  const scored = listings.map((o) => {
    const s = score(profile, o);
    // Preferred categories (Settings) give a small, visible boost.
    if (prefs.preferredCategories.includes(o.CATEGORY)) { s.match = Math.min(100, s.match + 8); s.reasons.push(`In your preferred category: ${o.CATEGORY}`); }
    return { ...o, ...s };
  });
  const recs = scored.filter((o) => o.eligible).sort((a, b) => b.match - a.match || a.DEADLINE.localeCompare(b.DEADLINE));
  const today = new Date().toISOString().slice(0, 10);
  const windowEnd = new Date(Date.now() + prefs.deadlineWindowDays * 864e5).toISOString().slice(0, 10);
  const active = tracker.filter((t) => ["Saved", "Applied", "In Progress", "Interview"].includes(t.STATUS));
  const upcoming = active.filter((t) => t.DEADLINE >= today && t.DEADLINE <= windowEnd).sort((a, b) => a.DEADLINE.localeCompare(b.DEADLINE));
  const filled = ["FULL_NAME", "PHONE", "INSTITUTION", "EDUCATION_LEVEL", "BRANCH", "GRADUATION_YEAR", "LOCATION", "SKILLS", "INTERESTS", "BIO"]
    .filter((k) => profile[k] !== null && profile[k] !== "" && profile[k] !== undefined).length;
  return ok(res, {
    profile: { name: profile.FULL_NAME, institution: profile.INSTITUTION, goal: profile.CAREER_GOAL, completion: filled * 10,
      avatarVersion: profile.AVATAR_VERSION },
    prefs,
    stats: {
      totalOpportunities: listings.length, matches: recs.length,
      saved: tracker.filter((t) => t.STATUS === "Saved").length,
      submitted: tracker.filter((t) => t.APPLIED_AT).length,
      inProgress: tracker.filter((t) => ["Applied", "In Progress", "Interview"].includes(t.STATUS)).length,
      upcomingDeadlines: upcoming.length, deadlineWindowDays: prefs.deadlineWindowDays,
      tracked: tracker.length,
      byStatus: Object.fromEntries(STATUSES.map((s) => [s, tracker.filter((t) => t.STATUS === s).length])),
    },
    recommended: recs.slice(0, 6),
    recent: [...listings].sort((a, b) => String(b.COLLECTED_AT).localeCompare(String(a.COLLECTED_AT))).slice(0, 4),
    activity: tracker.slice(0, 6),
    deadlines: upcoming.slice(0, 6),
    eligibility: Object.fromEntries(scored.map((o) => [o.OPPORTUNITY_ID, { match: o.match, eligible: o.eligible, checks: o.checks, reasons: o.reasons }])),
  });
});
