// Local integration test of the Vercel API handlers against real Snowflake (no secrets printed).
import fs from "node:fs";
const dir = process.env.LOCALAPPDATA + "\\pathbridge-secrets";
process.env.SNOWFLAKE_ACCOUNT ||= "DKJYKVV-GH27301";
process.env.SNOWFLAKE_USER ||= "PATHBRIDGE_SVC";
process.env.SNOWFLAKE_PRIVATE_KEY = fs.readFileSync(dir + "\\svc_key.p8", "utf8");
process.env.SESSION_SECRET = fs.readFileSync(dir + "\\session_secret.txt", "utf8").trim();
const web = "file:///" + process.argv[2].replace(/\\/g, "/") + "/api/";
const load = async (n) => (await import(web + n + ".js")).default;

let cookie = "";
function call(fn, { method = "GET", query = {}, body, csrf = true, origin = "https://pathbridge-blush.vercel.app" } = {}) {
  return new Promise((resolve) => {
    const headers = { host: "pathbridge-blush.vercel.app", cookie, "x-forwarded-for": "1.2.3." + Math.floor(Math.random() * 250) };
    if (method !== "GET") { headers.origin = origin; if (csrf) headers["x-requested-with"] = "PathBridge"; }
    let chunks = null;
    const res = { statusCode: 200, h: {}, setHeader(k, v) { this.h[k.toLowerCase()] = v; },
      end(s) { const sc = this.h["set-cookie"]; if (sc) cookie = sc.split(";")[0];
        let b; try { b = JSON.parse(s); } catch { b = { raw: s }; } resolve({ status: this.statusCode, body: b, headers: this.h }); } };
    fn({ method, query, body, headers, url: "/test" }, res);
  });
}
const results = [];
const check = (name, cond, extra = "") => { results.push(cond); console.log(`${cond ? "PASS" : "FAIL"}  ${name} ${extra}`); };
const [health, auth, profile, opps, tracker, dash, org, contact, files] = await Promise.all(
  ["health", "auth", "profile", "opportunities", "tracker", "dashboard", "org", "contact", "files"].map(load));
const ts = Date.now(), email = `qa.${ts}@example.com`, oemail = `qa.${ts + 1}@example.com`;

let r = await call(health); check("health", r.body.data?.database === "connected");
r = await call(opps, { query: { category: "Internships", deadline: "30", sort: "new" } }); check("filters: category+deadline+sort", r.body.ok && r.body.data.items.every((o) => o.CATEGORY === "Internships"), `(${r.body.data?.total})`);
r = await call(opps, { query: { location: "online" } }); check("filter: location", r.body.ok && r.body.data.items.every((o) => o.LOCATION.toLowerCase().includes("online")), `(${r.body.data?.total})`);
const oppId = (await call(opps, { query: { category: "Hackathons" } })).body.data.items[0].OPPORTUNITY_ID;
const opp2 = (await call(opps, { query: { category: "Jobs" } })).body.data.items[0].OPPORTUNITY_ID;

r = await call(auth, { method: "POST", query: { action: "register" }, body: { name: "QA Student", email, password: "Passw0rd123", role: "user" } });
const code = r.body.data?.recoveryCode;
check("register user + recovery code", r.body.ok && r.body.data.role === "user" && /^[A-F0-9]{4}(-[A-F0-9]{4}){4}$/.test(code));
r = await call(auth, { query: { action: "me" } }); check("me (persistent session)", r.body.data.signedIn && r.body.data.role === "user");
r = await call(org, { query: { section: "overview" } }); check("RBAC: user blocked from org panel", r.status === 403);
r = await call(profile, { method: "PUT", body: { FULL_NAME: "QA Student", PHONE: "+91 98765 43210", BIO: "Builder", EDUCATION_LEVEL: "Undergraduate", GRADUATION_YEAR: 2027, EDUCATION_YEAR: 3, SKILLS: "Python, SQL", INTERESTS: "AI", BRANCH: "CSE", INSTITUTION: "QA College", LOCATION: "Pune" } });
check("profile with phone/bio", r.body.ok && r.body.data.PHONE === "+91 98765 43210" && r.body.data.BIO === "Builder");
r = await call(profile, { method: "PUT", body: { FULL_NAME: "QA", PHONE: "abc<script>", GRADUATION_YEAR: 2027 } }); check("invalid phone rejected", r.status === 400);
r = await call(profile, { method: "PUT", query: { section: "preferences" }, body: { preferredCategories: ["Hackathons", "Bogus"], deadlineWindowDays: 30, deadlineAlerts: false } });
check("preferences saved + sanitized", r.body.ok && r.body.data.PREFERENCES.preferredCategories.join() === "Hackathons" && r.body.data.PREFERENCES.deadlineWindowDays === 30);
const png = Buffer.from("89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8ffff3f0005fe02fea7d6a4c50000000049454e44ae426082", "hex").toString("base64");
r = await call(files, { method: "POST", query: { kind: "avatar" }, body: { mime: "image/png", filename: "me.png", data: png } }); check("avatar upload", r.body.ok);
r = await call(files, { method: "POST", query: { kind: "avatar" }, body: { mime: "image/png", filename: "x.png", data: Buffer.from("<script>alert(1)</script>").toString("base64") } }); check("spoofed image rejected", r.status === 400);
const pdf = Buffer.concat([Buffer.from("%PDF-1.4\n"), Buffer.alloc(900000, 65)]).toString("base64");
r = await call(files, { method: "POST", query: { kind: "resume" }, body: { mime: "application/pdf", filename: "cv.pdf", data: pdf } }); check("resume upload (900KB, chunked)", r.body.ok);
r = await call(files, { query: { kind: "resume" } }); check("resume download intact", r.status === 200 && r.headers["content-type"] === "application/pdf");
r = await call(profile); check("profile shows resume/avatar", r.body.data.RESUME_NAME === "cv.pdf" && !!r.body.data.AVATAR_VERSION);

r = await call(tracker, { method: "POST", body: { opportunityId: oppId, action: "save" } }); const appId = r.body.data?.applicationId; check("save -> Saved", r.body.data?.status === "Saved");
r = await call(tracker, { method: "POST", body: { opportunityId: oppId, action: "save" } }); check("duplicate save prevented", r.body.data?.applicationId === appId);
r = await call(tracker, { method: "POST", body: { opportunityId: oppId, action: "applied" } }); check("mark applied upgrades same record", r.body.data?.status === "Applied" && r.body.data.applicationId === appId);
r = await call(tracker, { method: "POST", body: { opportunityId: oppId, action: "save" } }); check("save does not downgrade Applied", r.body.data?.status === "Applied");
r = await call(tracker, { method: "POST", body: { opportunityId: opp2, action: "save" } });
r = await call(tracker, { method: "PATCH", body: { applicationId: appId, status: "Interview", notes: "Round 1" } }); check("status -> Interview", r.body.ok);
r = await call(tracker, { method: "PATCH", body: { applicationId: appId, status: "Hacked" } }); check("invalid status rejected", r.status === 400);
r = await call(tracker); const t = r.body.data.find((x) => x.APPLICATION_ID === appId);
check("tracker rows joined + dates", r.body.data.length === 2 && t.STATUS === "Interview" && !!t.SAVED_AT && !!t.APPLIED_AT && !!t.TITLE && !!t.APPLY_URL);
r = await call(dash); const st = r.body.data?.stats;
check("dashboard stats from DB", st && st.saved === 1 && st.submitted === 1 && st.inProgress === 1 && st.tracked === 2 && st.totalOpportunities > 0, JSON.stringify({ saved: st?.saved, submitted: st?.submitted, inProgress: st?.inProgress, upcoming: st?.upcomingDeadlines }));
check("dashboard recent + activity", r.body.data.recent.length > 0 && r.body.data.activity.length === 2);

r = await call(auth, { method: "POST", query: { action: "change-password" }, body: { currentPassword: "wrong", newPassword: "NewPassw0rd1" } }); check("change pw requires current", r.status === 400);
r = await call(auth, { method: "POST", query: { action: "change-password" }, body: { currentPassword: "Passw0rd123", newPassword: "NewPassw0rd1" } }); check("change password", r.body.ok);
const userCookie = cookie;
await call(auth, { method: "POST", query: { action: "logout" } });
r = await call(tracker); check("logged out -> 401", r.status === 401);
r = await call(auth, { method: "POST", query: { action: "verify-recovery" }, body: { email, recoveryCode: "AAAA-BBBB-CCCC-DDDD-EEEE" } }); check("wrong recovery code rejected", r.status === 400);
r = await call(auth, { method: "POST", query: { action: "reset" }, body: { email, recoveryCode: code.toLowerCase(), newPassword: "Reset1234pw" } }); check("reset password with recovery code", r.body.ok && r.body.data.recoveryCode !== code);
r = await call(auth, { method: "POST", query: { action: "login" }, body: { email, password: "NewPassw0rd1" } }); check("old password no longer works", r.status === 401);
r = await call(auth, { method: "POST", query: { action: "login" }, body: { email, password: "Reset1234pw" } }); check("login with reset password", r.body.ok && r.body.data.role === "user");
r = await call(tracker); check("tracker persists after re-login", r.body.data.length === 2);

await call(auth, { method: "POST", query: { action: "logout" } });
r = await call(auth, { method: "POST", query: { action: "register" }, body: { name: "QA Org Foundation", email: oemail, password: "Passw0rd123", role: "organization" } });
check("register organization", r.body.ok && r.body.data.role === "organization");
r = await call(tracker); check("RBAC: org blocked from student tracker", r.status === 403);
r = await call(dash); check("RBAC: org blocked from student dashboard", r.status === 403);
r = await call(tracker, { method: "PATCH", body: { applicationId: appId, status: "Accepted" } }); check("org cannot touch user data", r.status === 403);
r = await call(org, { method: "PUT", query: { section: "profile" }, body: { NAME: "QA Org Foundation", EMAIL: oemail, WEBSITE: "javascript:alert(1)" } }); check("org website must be https", r.status === 400);
r = await call(org, { method: "PUT", query: { section: "profile" }, body: { NAME: "QA Org Foundation", EMAIL: oemail, WEBSITE: "https://example.org", DESCRIPTION: "We fund students", CONTACT_PERSON: "Asha", LOCATION: "Pune" } }); check("org profile update", r.body.ok && r.body.data.WEBSITE === "https://example.org/");
r = await call(files, { method: "POST", query: { kind: "logo" }, body: { mime: "image/png", filename: "logo.png", data: png } }); check("org logo upload", r.body.ok);
r = await call(org, { method: "POST", query: { section: "submissions" }, body: { title: "QA Scholarship", category: "Scholarships", description: "short", applyUrl: "https://example.org/apply", deadline: "2027-03-01", contactInfo: "asha@example.org" } }); check("submission validation", r.status === 400);
r = await call(org, { method: "POST", query: { section: "submissions" }, body: { title: "QA Merit Scholarship 2027", category: "Scholarships", description: "Merit scholarship for undergraduate engineering students in Maharashtra.", eligibility: "UG, CGPA 7+", location: "Pune", mode: "Online", applyUrl: "https://example.org/apply", deadline: "2027-03-01", contactInfo: "asha@example.org" } });
check("submit opportunity -> Pending Review", r.body.data?.status === "Pending Review");
r = await call(org, { query: { section: "overview" } }); check("org overview counts", r.body.data?.stats.pending === 1 && r.body.data.completion === 100);
r = await call(opps, { query: { q: "QA Merit Scholarship" } }); check("pending submission NOT published", r.body.data.total === 0);
r = await call(contact, { method: "POST", body: { name: "QA Org Foundation", email: oemail, subject: "Feature our event", message: "We would like to list our hackathon on PathBridge.", details: "Dec 2026, Pune" } }); check("contact admin saved", r.body.ok);
r = await call(contact); check("org sees own messages", r.body.data.length === 1);
r = await call(contact, { method: "POST", body: { email: "bad", subject: "x", message: "y" } }); check("contact validation", r.status === 400);
cookie = userCookie.replace(/.$/, "x"); r = await call(dash); check("tampered session rejected", r.status === 401);
console.log(`\n${results.filter(Boolean).length}/${results.length} checks passed`);
