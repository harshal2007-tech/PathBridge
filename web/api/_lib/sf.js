// Snowflake SQL API client (key-pair JWT). Server-side only: credentials come from Vercel env vars.
import crypto from "node:crypto";

const env = (k, d = "") => String(process.env[k] || d).trim();
const ACCOUNT = env("SNOWFLAKE_ACCOUNT").toUpperCase();
const USER = env("SNOWFLAKE_USER").toUpperCase();
const FQ = "PATHBRIDGE_DB.APP";
let cachedJwt = null;

function jwt() {
  const now = Math.floor(Date.now() / 1000);
  if (cachedJwt && cachedJwt.exp - 60 > now) return cachedJwt.token;
  const key = crypto.createPrivateKey(env("SNOWFLAKE_PRIVATE_KEY").replace(/\\n/g, "\n"));
  const der = crypto.createPublicKey(key).export({ type: "spki", format: "der" });
  const fp = "SHA256:" + crypto.createHash("sha256").update(der).digest("base64");
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const exp = now + 3000;
  const body = `${b64({ alg: "RS256", typ: "JWT" })}.${b64({ iss: `${ACCOUNT}.${USER}.${fp}`, sub: `${ACCOUNT}.${USER}`, iat: now, exp })}`;
  const sig = crypto.sign("RSA-SHA256", Buffer.from(body), key).toString("base64url");
  cachedJwt = { token: `${body}.${sig}`, exp };
  return cachedJwt.token;
}

function bind(values) {
  const out = {};
  values.forEach((v, i) => {
    out[String(i + 1)] = v === null || v === undefined
      ? { type: "TEXT", value: null }
      : typeof v === "number" ? { type: Number.isInteger(v) ? "FIXED" : "REAL", value: String(v) }
        : { type: "TEXT", value: String(v) };
  });
  return out;
}

/** Run one parameterized statement. Returns array of row objects keyed by column name. */
export async function sql(statement, params = []) {
  const res = await fetch(`https://${ACCOUNT.toLowerCase()}.snowflakecomputing.com/api/v2/statements`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${jwt()}`,
      "X-Snowflake-Authorization-Token-Type": "KEYPAIR_JWT",
      "Content-Type": "application/json",
      Accept: "application/json",
      "User-Agent": "PathBridgeAPI/1.0",
    },
    body: JSON.stringify({
      statement, timeout: 30, bindings: bind(params),
      database: "PATHBRIDGE_DB", schema: "APP", warehouse: env("SNOWFLAKE_WAREHOUSE", "COMPUTE_WH"),
      role: env("SNOWFLAKE_ROLE", "PATHBRIDGE_APP_ROLE"),
    }),
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(`Snowflake ${res.status}: ${j.message || "request failed"}`);
    err.status = res.status;
    throw err;
  }
  const cols = (j.resultSetMetaData?.rowType || []).map((c) => c.name);
  const rows = j.data || [];
  if (j.resultSetMetaData?.partitionInfo?.length > 1) {
    for (let p = 1; p < j.resultSetMetaData.partitionInfo.length; p++) {
      const pr = await fetch(`https://${ACCOUNT.toLowerCase()}.snowflakecomputing.com/api/v2/statements/${j.statementHandle}?partition=${p}`,
        { headers: { Authorization: `Bearer ${jwt()}`, "X-Snowflake-Authorization-Token-Type": "KEYPAIR_JWT", Accept: "application/json" } });
      rows.push(...((await pr.json()).data || []));
    }
  }
  return rows.map((r) => Object.fromEntries(cols.map((c, i) => [c, r[i]])));
}

export { FQ };
