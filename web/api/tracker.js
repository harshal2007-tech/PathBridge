// Unified tracker: one record per (student, opportunity). Saved, Applied and Tracker views all read this table,
// which removes the old drift between the separate saved and applications tables.
import { handler, ok, requireUser, body, clean, newId, OPP_RE, STATUSES, APPLIED_STATES, HttpError } from "./_lib/http.js";
import { sql, FQ } from "./_lib/sf.js";

export async function trackerRows(sid) {
  // Saved items whose deadline has passed become Expired (applied items keep their real status).
  await sql(`UPDATE ${FQ}.APPLICATIONS a SET STATUS = 'Expired', UPDATED_AT = CURRENT_TIMESTAMP()
             FROM ${FQ}.OPPORTUNITIES o WHERE a.OPPORTUNITY_ID = o.OPPORTUNITY_ID AND a.STUDENT_ID = ?
             AND a.STATUS = 'Saved' AND o.DEADLINE < CURRENT_DATE()`, [sid]);
  return sql(`SELECT a.APPLICATION_ID, a.OPPORTUNITY_ID, a.STATUS, a.NOTES,
        TO_VARCHAR(a.SAVED_AT, 'YYYY-MM-DD') AS SAVED_AT, TO_VARCHAR(a.APPLIED_AT, 'YYYY-MM-DD') AS APPLIED_AT,
        TO_VARCHAR(a.UPDATED_AT, 'YYYY-MM-DD HH24:MI') AS UPDATED_AT,
        o.TITLE, o.ORGANIZATION, o.CATEGORY, TO_VARCHAR(o.DEADLINE, 'YYYY-MM-DD') AS DEADLINE, o.APPLY_URL, o.SOURCE_NAME, o.LOCATION
      FROM ${FQ}.APPLICATIONS a JOIN ${FQ}.OPPORTUNITIES o ON o.OPPORTUNITY_ID = a.OPPORTUNITY_ID
      WHERE a.STUDENT_ID = ? ORDER BY a.UPDATED_AT DESC`, [sid]);
}

export default handler(["GET", "POST", "PATCH", "DELETE"], async (req, res) => {
  const sid = requireUser(req, "user");
  if (req.method === "GET") return ok(res, await trackerRows(sid));
  const b = body(req);

  if (req.method === "POST") {
    // action: "save" adds to tracker as Saved; "applied" records that the student confirmed they applied.
    const id = String(b.opportunityId || "");
    const action = b.action === "applied" ? "applied" : "save";
    if (!OPP_RE.test(id)) throw new HttpError(400, "Invalid opportunity id.");
    if (!(await sql(`SELECT 1 FROM ${FQ}.OPPORTUNITIES WHERE OPPORTUNITY_ID = ?`, [id])).length) throw new HttpError(404, "Opportunity not found.");
    const status = action === "applied" ? "Applied" : "Saved";
    await sql(`MERGE INTO ${FQ}.APPLICATIONS t USING (SELECT ? AS SID, ? AS OID) s
        ON t.STUDENT_ID = s.SID AND t.OPPORTUNITY_ID = s.OID
        WHEN MATCHED AND ? = 'Applied' AND t.STATUS IN ('Saved', 'Expired') THEN
          UPDATE SET STATUS = 'Applied', APPLIED_AT = COALESCE(t.APPLIED_AT, CURRENT_TIMESTAMP()), UPDATED_AT = CURRENT_TIMESTAMP()
        WHEN NOT MATCHED THEN INSERT (APPLICATION_ID, STUDENT_ID, OPPORTUNITY_ID, STATUS, NOTES, SAVED_AT, APPLIED_AT, CREATED_AT, UPDATED_AT)
          VALUES (?, s.SID, s.OID, ?, '', CURRENT_TIMESTAMP(), IFF(? = 'Applied', CURRENT_TIMESTAMP(), NULL), CURRENT_TIMESTAMP(), CURRENT_TIMESTAMP())`,
      [sid, id, status, newId("APP"), status, status]);
    const row = (await sql(`SELECT APPLICATION_ID, STATUS FROM ${FQ}.APPLICATIONS WHERE STUDENT_ID = ? AND OPPORTUNITY_ID = ?`, [sid, id]))[0];
    return ok(res, { applicationId: row.APPLICATION_ID, status: row.STATUS });
  }

  const appId = String(b.applicationId || "");
  if (!/^APP-[A-Z0-9]{6,24}$/.test(appId)) throw new HttpError(400, "Invalid tracker item.");
  // Ownership check: every write is scoped to the signed-in student.
  const owned = await sql(`SELECT STATUS FROM ${FQ}.APPLICATIONS WHERE APPLICATION_ID = ? AND STUDENT_ID = ?`, [appId, sid]);
  if (!owned.length) throw new HttpError(404, "Tracker item not found.");

  if (req.method === "PATCH") {
    const status = b.status ?? owned[0].STATUS;
    if (!STATUSES.includes(status)) throw new HttpError(400, "Invalid status.");
    const applied = APPLIED_STATES.includes(status) ? "Y" : "N";
    await sql(`UPDATE ${FQ}.APPLICATIONS SET STATUS = ?, NOTES = COALESCE(?, NOTES),
        APPLIED_AT = IFF(? = 'Y', COALESCE(APPLIED_AT, CURRENT_TIMESTAMP()), IFF(? = 'Saved', NULL, APPLIED_AT)),
        UPDATED_AT = CURRENT_TIMESTAMP() WHERE APPLICATION_ID = ? AND STUDENT_ID = ?`,
      [status, b.notes == null ? null : clean(b.notes, 2000), applied, status, appId, sid]);
    return ok(res, { applicationId: appId, status });
  }
  await sql(`DELETE FROM ${FQ}.APPLICATIONS WHERE APPLICATION_ID = ? AND STUDENT_ID = ?`, [appId, sid]);
  return ok(res, { deleted: true });
});
