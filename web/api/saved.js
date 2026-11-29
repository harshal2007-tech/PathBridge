import { handler, ok, requireUser, body, OPP_RE, HttpError } from "./_lib/http.js";
import { sql, FQ } from "./_lib/sf.js";

export default handler(["GET", "POST", "DELETE"], async (req, res) => {
  const sid = requireUser(req);
  if (req.method === "GET") {
    const rows = await sql(`SELECT OPPORTUNITY_ID FROM ${FQ}.SAVED_OPPORTUNITIES WHERE STUDENT_ID = ? ORDER BY SAVED_AT DESC`, [sid]);
    return ok(res, rows.map((r) => r.OPPORTUNITY_ID));
  }
  const id = String(body(req).opportunityId || "");
  if (!OPP_RE.test(id)) throw new HttpError(400, "Invalid opportunity id.");
  if (req.method === "POST") {
    const exists = await sql(`SELECT 1 FROM ${FQ}.OPPORTUNITIES WHERE OPPORTUNITY_ID = ?`, [id]);
    if (!exists.length) throw new HttpError(404, "Opportunity not found.");
    await sql(`MERGE INTO ${FQ}.SAVED_OPPORTUNITIES t USING (SELECT ? AS SID, ? AS OID) s
               ON t.STUDENT_ID = s.SID AND t.OPPORTUNITY_ID = s.OID
               WHEN NOT MATCHED THEN INSERT (STUDENT_ID, OPPORTUNITY_ID) VALUES (s.SID, s.OID)`, [sid, id]);
    return ok(res, { saved: true });
  }
  await sql(`DELETE FROM ${FQ}.SAVED_OPPORTUNITIES WHERE STUDENT_ID = ? AND OPPORTUNITY_ID = ?`, [sid, id]);
  return ok(res, { saved: false });
});
