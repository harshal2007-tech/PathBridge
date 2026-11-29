import { handler, ok, requireUser, body, clean, newId, OPP_RE, STATUSES, HttpError } from "./_lib/http.js";
import { sql, FQ } from "./_lib/sf.js";

export default handler(["GET", "POST", "PATCH", "DELETE"], async (req, res) => {
  const sid = requireUser(req);
  if (req.method === "GET") {
    const rows = await sql(`SELECT APPLICATION_ID, OPPORTUNITY_ID, STATUS, NOTES, TO_VARCHAR(UPDATED_AT, 'YYYY-MM-DD HH24:MI') AS UPDATED_AT
        FROM ${FQ}.APPLICATIONS WHERE STUDENT_ID = ? ORDER BY UPDATED_AT DESC`, [sid]);
    return ok(res, rows);
  }
  const b = body(req);
  if (req.method === "POST") {
    const id = String(b.opportunityId || "");
    if (!OPP_RE.test(id)) throw new HttpError(400, "Invalid opportunity id.");
    const opp = await sql(`SELECT 1 FROM ${FQ}.OPPORTUNITIES WHERE OPPORTUNITY_ID = ?`, [id]);
    if (!opp.length) throw new HttpError(404, "Opportunity not found.");
    const dup = await sql(`SELECT APPLICATION_ID FROM ${FQ}.APPLICATIONS WHERE STUDENT_ID = ? AND OPPORTUNITY_ID = ?`, [sid, id]);
    if (dup.length) return ok(res, { applicationId: dup[0].APPLICATION_ID, created: false });
    const appId = newId("APP");
    await sql(`INSERT INTO ${FQ}.APPLICATIONS (APPLICATION_ID, STUDENT_ID, OPPORTUNITY_ID, STATUS, NOTES) VALUES (?, ?, ?, 'Interested', '')`,
      [appId, sid, id]);
    return ok(res, { applicationId: appId, created: true });
  }
  const appId = String(b.applicationId || "");
  if (!/^APP-[A-Z0-9]{6,24}$/.test(appId)) throw new HttpError(400, "Invalid application id.");
  // Ownership check: every write is scoped to the signed-in student.
  const owned = await sql(`SELECT 1 FROM ${FQ}.APPLICATIONS WHERE APPLICATION_ID = ? AND STUDENT_ID = ?`, [appId, sid]);
  if (!owned.length) throw new HttpError(404, "Application not found.");
  if (req.method === "PATCH") {
    if (!STATUSES.includes(b.status)) throw new HttpError(400, "Invalid status.");
    await sql(`UPDATE ${FQ}.APPLICATIONS SET STATUS = ?, NOTES = ?, UPDATED_AT = CURRENT_TIMESTAMP()
               WHERE APPLICATION_ID = ? AND STUDENT_ID = ?`, [b.status, clean(b.notes, 2000), appId, sid]);
    return ok(res, { applicationId: appId, status: b.status });
  }
  await sql(`DELETE FROM ${FQ}.APPLICATIONS WHERE APPLICATION_ID = ? AND STUDENT_ID = ?`, [appId, sid]);
  return ok(res, { deleted: true });
});
