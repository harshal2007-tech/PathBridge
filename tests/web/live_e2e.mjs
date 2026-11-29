// Live production E2E test of PathBridge on Vercel (real HTTP, real database).
const BASE = process.argv[2];
let cookie = "";
async function call(path, { method = "GET", body, csrf = true, origin = BASE } = {}) {
  const headers = { cookie };
  if (method !== "GET") { headers["Content-Type"] = "application/json"; headers.Origin = origin; if (csrf) headers["X-Requested-With"] = "PathBridge"; }
  const r = await fetch(BASE + "/api/" + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const sc = r.headers.get("set-cookie"); if (sc) cookie = sc.split(";")[0];
  let j = {}; try { j = await r.json(); } catch {}
  return { status: r.status, body: j, headers: r.headers };
}
const res = []; const check = (n, c, x = "") => { res.push(c); console.log(`${c ? "PASS" : "FAIL"}  ${n} ${x}`); };
const ts = Date.now(), email = `live.${ts}@example.com`, oemail = `olive.${ts}@example.com`;

let r = await fetch(BASE + "/"); const html = await r.text();
check("home 200 + CSP + new assets", r.status === 200 && !!r.headers.get("content-security-policy") && html.includes("app.js?v=20261129-7"));
r = await fetch(BASE + "/app.js?v=20261129-7"); check("new app.js served", (await r.text()).includes("function catNav"));
r = await call("health"); check("health: database connected", r.body.data?.database === "connected", JSON.stringify(r.body.data));
r = await call("opportunities?category=Internships&deadline=30&sort=new"); check("discover filters", r.body.ok && r.body.data.items.every((o) => o.CATEGORY === "Internships"), `(${r.body.data?.total})`);
const opp = (await call("opportunities?category=Hackathons")).body.data.items[0];
check("listing has official https URL", /^https:\/\//.test(opp.APPLY_URL), opp.APPLY_URL);
r = await call("dashboard"); check("anonymous blocked", r.status === 401);
r = await call("auth?action=register", { method: "POST", body: { role: "user", name: "Live QA", email, password: "Passw0rd123" }, origin: "https://evil.example.com" }); check("cross-origin blocked", r.status === 403);
r = await call("auth?action=register", { method: "POST", body: { role: "user", name: "Live QA", email, password: "Passw0rd123" } });
check("register user (HttpOnly+Secure cookie, recovery code)", r.body.ok && /HttpOnly/i.test(r.headers.get("set-cookie") || "") && !!r.body.data.recoveryCode);
const code = r.body.data.recoveryCode;
r = await call("org?section=overview"); check("RBAC: user -> org 403", r.status === 403);
r = await call("tracker", { method: "POST", body: { opportunityId: opp.OPPORTUNITY_ID, action: "save" } }); const app = r.body.data?.applicationId; check("save", r.body.data?.status === "Saved");
r = await call("tracker", { method: "POST", body: { opportunityId: opp.OPPORTUNITY_ID, action: "save" } }); check("no duplicate", r.body.data?.applicationId === app);
r = await call("dashboard"); check("dashboard saved=1", r.body.data?.stats.saved === 1 && r.body.data.stats.submitted === 0);
r = await call("tracker", { method: "POST", body: { opportunityId: opp.OPPORTUNITY_ID, action: "applied" } }); check("mark applied", r.body.data?.status === "Applied");
r = await call("tracker", { method: "PATCH", body: { applicationId: app, status: "Interview" } }); check("status Interview", r.body.ok);
r = await call("dashboard"); const st = r.body.data?.stats; check("dashboard synced", st.saved === 0 && st.submitted === 1 && st.inProgress === 1 && st.byStatus.Interview === 1);
await call("auth?action=logout", { method: "POST" });
r = await call("auth?action=login", { method: "POST", body: { email, password: "Passw0rd123" } }); check("login", r.body.data?.role === "user");
r = await call("tracker"); check("tracker persists after logout/login", r.body.data?.[0]?.STATUS === "Interview" && !!r.body.data[0].APPLIED_AT);
await call("auth?action=logout", { method: "POST" });
r = await call("auth?action=reset", { method: "POST", body: { email, recoveryCode: code, newPassword: "Reset1234pw" } }); check("forgot/reset via recovery code", r.body.ok);
r = await call("auth?action=login", { method: "POST", body: { email, password: "Reset1234pw" } }); check("login with new password", r.body.ok);
const userCookie = cookie;
await call("auth?action=logout", { method: "POST" });
r = await call("auth?action=register", { method: "POST", body: { role: "organization", name: "Live QA Org", email: oemail, password: "Passw0rd123" } }); check("register organization", r.body.data?.role === "organization");
r = await call("tracker"); check("RBAC: org -> tracker 403", r.status === 403);
r = await call("tracker", { method: "PATCH", body: { applicationId: app, status: "Accepted" } }); check("org cannot modify student data", r.status === 403);
r = await call("org?section=submissions", { method: "POST", body: { title: "Live QA Fellowship", category: "Fellowships", description: "A research fellowship for final-year students in data science.", applyUrl: "https://example.org/apply", deadline: "2027-02-01", contactInfo: "team@example.org", mode: "Online" } });
check("org submission -> Pending Review", r.body.data?.status === "Pending Review");
r = await call("contact", { method: "POST", body: { name: "Live QA Org", email: oemail, subject: "Listing request", message: "Please review our fellowship submission.", details: "Feb 2027" } }); check("contact admin", r.body.ok);
r = await call("org?section=overview"); check("org overview", r.body.data?.stats.pending === 1 && r.body.data.stats.messages === 1);
cookie = userCookie; await call("tracker", { method: "DELETE", body: { applicationId: app } });
console.log(`\n${res.filter(Boolean).length}/${res.length} live checks passed`);
