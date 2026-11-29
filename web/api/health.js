import { send } from "./_lib/http.js";
import { sql } from "./_lib/sf.js";

export default async function health(req, res) {
  const started = Date.now();
  try {
    const r = await sql("SELECT COUNT(*) AS N FROM PATHBRIDGE_DB.APP.OPPORTUNITIES WHERE IS_DEMO_DATA = FALSE AND DEADLINE >= CURRENT_DATE()");
    return send(res, 200, { ok: true, data: { status: "ok", database: "connected", openListings: parseInt(r[0].N, 10),
      latencyMs: Date.now() - started, sessionConfigured: (process.env.SESSION_SECRET || "").length >= 32 }, error: null });
  } catch (e) {
    console.error("health:", e.message);
    return send(res, 503, { ok: false, data: { status: "degraded", database: "unreachable" }, error: "Database unavailable" });
  }
}
