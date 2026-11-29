// End-to-end smoke test of the PathBridge Convex backend, including a real-time subscription.
// Usage: node scripts/convex-smoke-test.mjs   (reads CONVEX_URL + PATHBRIDGE_SERVER_SECRET from .env.local)
import { readFileSync } from "node:fs";
import { ConvexClient, ConvexHttpClient } from "convex/browser";
import { anyApi } from "convex/server";

const env = Object.fromEntries(
  readFileSync(new URL("../.env.local", import.meta.url), "utf8")
    .split(/\r?\n/)
    .filter((l) => l && !l.startsWith("#") && l.includes("="))
    .map((l) => [l.slice(0, l.indexOf("=")).trim(), l.slice(l.indexOf("=") + 1).split(" #")[0].trim()]),
);
const url = env.CONVEX_URL;
const serverKey = env.PATHBRIDGE_SERVER_SECRET;
if (!url || !serverKey) throw new Error("CONVEX_URL / PATHBRIDGE_SERVER_SECRET missing in .env.local");

const api = anyApi;
const http = new ConvexHttpClient(url);
const live = new ConvexClient(url);
const STUDENT = "STU-QA-SMOKE";
const results = [];
const check = (name, ok, extra = "") => {
  results.push({ name, ok });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${extra ? "  " + extra : ""}`);
};

try {
  // Security: wrong key must be rejected
  let rejected = false;
  try { await http.query(api.opportunities.list, { serverKey: "x".repeat(64) }); } catch { rejected = true; }
  check("rejects calls without the server secret", rejected);

  const opps = await http.query(api.opportunities.list, { serverKey });
  check("opportunities:list", opps.length >= 30, `(${opps.length} records)`);
  const hits = await http.query(api.opportunities.search, { serverKey, text: "machine learning" });
  check("opportunities:search (full-text)", hits.length > 0, `(${hits.length} hits)`);
  const interns = await http.query(api.opportunities.search, { serverKey, categories: ["Internships"], openOnDate: "2026-11-29" });
  check("opportunities:search (category filter)", interns.length > 0 && interns.every((o) => o.category === "Internships"));

  await http.mutation(api.students.upsert, {
    serverKey, studentId: STUDENT, fullName: "QA Smoke (Demo)", educationLevel: "Undergraduate",
    fieldOfStudy: "CS", institution: "QA", graduationYear: 2027, cgpa: 8, location: "Pune",
    skills: ["Python", "SQL"], interests: ["AI"], careerGoal: "Test",
  });
  const st = await http.query(api.students.get, { serverKey, studentId: STUDENT });
  check("students:upsert + get", st?.fullName === "QA Smoke (Demo)" && st.interests.includes("AI"));

  let badInput = false;
  try {
    await http.mutation(api.students.upsert, { ...{ serverKey, studentId: STUDENT, fullName: "x", educationLevel: "Wizard",
      fieldOfStudy: "", institution: "", graduationYear: 2027, cgpa: 99, location: "", skills: [], interests: [], careerGoal: "" } });
  } catch { badInput = true; }
  check("input validation rejects invalid profile", badInput);

  // Real-time subscription: dashboard stats must push an update after a mutation
  const updates = [];
  const unsub = live.onUpdate(api.dashboard.stats, { serverKey, studentId: STUDENT, today: "2026-11-29" }, (s) => updates.push(s));
  await new Promise((r) => setTimeout(r, 1500));
  const before = updates.length;
  await http.mutation(api.saved.save, { serverKey, studentId: STUDENT, opportunityId: opps[0].externalId });
  await new Promise((r) => setTimeout(r, 2000));
  const latest = updates.at(-1);
  check("real-time subscription pushes dashboard update", updates.length > before && latest?.savedCount === 1,
    `(${updates.length} pushes)`);
  unsub();

  const saved = await http.query(api.saved.listForStudent, { serverKey, studentId: STUDENT });
  check("saved:save + listForStudent", saved.length === 1);
  const app = await http.mutation(api.applications.create, { serverKey, studentId: STUDENT, opportunityId: opps[1].externalId });
  await http.mutation(api.applications.updateStatus, { serverKey, studentId: STUDENT, applicationId: app.applicationId, status: "Interview" });
  const apps = await http.query(api.applications.listForStudent, { serverKey, studentId: STUDENT });
  check("applications:create + updateStatus", apps[0]?.status === "Interview");

  // Isolation: another student cannot modify this application
  let isolated = false;
  try {
    await http.mutation(api.applications.updateStatus, { serverKey, studentId: "STU-DEMO-002", applicationId: app.applicationId, status: "Offer" });
  } catch { isolated = true; }
  check("user-level isolation on applications", isolated);

  const stats = await http.query(api.dashboard.stats, { serverKey, studentId: STUDENT, today: "2026-11-29" });
  check("dashboard:stats", stats.savedCount === 1 && stats.byStatus.Interview === 1 && stats.unreadNotifications >= 1);
  const ctx = await http.query(api.dashboard.aiContext, { serverKey, studentId: STUDENT });
  check("dashboard:aiContext (no PII)", !("email" in ctx) && ctx.skills.includes("Python"));

  // Cleanup
  await http.mutation(api.applications.remove, { serverKey, studentId: STUDENT, applicationId: app.applicationId });
  await http.mutation(api.saved.remove, { serverKey, studentId: STUDENT, opportunityId: opps[0].externalId });
} finally {
  await live.close();
}
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} checks passed`);
process.exit(failed ? 1 : 0);
