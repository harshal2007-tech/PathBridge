// Private file storage (profile picture, resume, organization logo) in Snowflake, owner-scoped.
import { handler, body, session, send, ok, HttpError, rateLimit } from "./_lib/http.js";
import { sql, FQ } from "./_lib/sf.js";

const CHUNK = 400000; // base64 chars per row, keeps each SQL API request small
const KINDS = {
  avatar: { roles: ["user"], max: 300 * 1024, types: { "image/png": [0x89, 0x50, 0x4e, 0x47], "image/jpeg": [0xff, 0xd8, 0xff], "image/webp": [0x52, 0x49, 0x46, 0x46] } },
  logo: { roles: ["organization"], max: 300 * 1024, types: { "image/png": [0x89, 0x50, 0x4e, 0x47], "image/jpeg": [0xff, 0xd8, 0xff], "image/webp": [0x52, 0x49, 0x46, 0x46] } },
  resume: { roles: ["user"], max: 2 * 1024 * 1024, types: { "application/pdf": [0x25, 0x50, 0x44, 0x46] } },
};

export const config = { api: { bodyParser: { sizeLimit: "4mb" } } };

export default handler(["GET", "POST", "DELETE"], async (req, res) => {
  const s = session(req);
  if (!s) throw new HttpError(401, "Please sign in to continue.");
  const kind = String(req.query.kind || "");
  const spec = KINDS[kind];
  if (!spec) throw new HttpError(400, "Unknown file type.");
  if (!spec.roles.includes(s.role)) throw new HttpError(403, "Your account type cannot access this file.");

  if (req.method === "GET") {
    const rows = await sql(`SELECT MIME, FILENAME, DATA_B64 FROM ${FQ}.USER_FILES WHERE OWNER_ID = ? AND KIND = ? ORDER BY CHUNK_NO`, [s.id, kind]);
    if (!rows.length) throw new HttpError(404, "No file uploaded.");
    const buf = Buffer.from(rows.map((r) => r.DATA_B64).join(""), "base64");
    res.statusCode = 200;
    res.setHeader("Content-Type", rows[0].MIME);
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Content-Security-Policy", "default-src 'none'; sandbox");
    const safeName = String(rows[0].FILENAME || kind).replace(/[^A-Za-z0-9._-]/g, "_").slice(0, 100);
    res.setHeader("Content-Disposition", `${kind === "resume" && req.query.download ? "attachment" : "inline"}; filename="${safeName}"`);
    return res.end(buf);
  }

  if (req.method === "DELETE") {
    await sql(`DELETE FROM ${FQ}.USER_FILES WHERE OWNER_ID = ? AND KIND = ?`, [s.id, kind]);
    await stamp(s, kind, null);
    return ok(res, { deleted: true });
  }

  rateLimit(req, "upload", 20);
  const b = body(req);
  const mime = String(b.mime || "");
  const magic = spec.types[mime];
  if (!magic) throw new HttpError(400, kind === "resume" ? "Resume must be a PDF file." : "Image must be PNG, JPEG or WebP.");
  const data = String(b.data || "");
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(data)) throw new HttpError(400, "File data is not valid.");
  const buf = Buffer.from(data, "base64");
  if (!buf.length) throw new HttpError(400, "File is empty.");
  if (buf.length > spec.max) throw new HttpError(413, `File is too large (max ${Math.round(spec.max / 1024)} KB).`);
  // Validate real content by magic bytes, not just the declared type.
  if (!magic.every((byte, i) => buf[i] === byte)) throw new HttpError(400, "File content does not match its type.");
  if (mime === "image/webp" && buf.subarray(8, 12).toString() !== "WEBP") throw new HttpError(400, "File content does not match its type.");
  const filename = String(b.filename || kind).replace(/[^A-Za-z0-9._ -]/g, "_").slice(0, 120);
  const b64 = buf.toString("base64");

  await sql(`DELETE FROM ${FQ}.USER_FILES WHERE OWNER_ID = ? AND KIND = ?`, [s.id, kind]);
  for (let i = 0, n = 0; i < b64.length; i += CHUNK, n++) {
    await sql(`INSERT INTO ${FQ}.USER_FILES (OWNER_ID, KIND, CHUNK_NO, MIME, FILENAME, SIZE_BYTES, DATA_B64) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [s.id, kind, n, mime, filename, buf.length, b64.slice(i, i + CHUNK)]);
  }
  await stamp(s, kind, filename);
  return send(res, 200, { ok: true, data: { uploaded: true, filename, size: buf.length }, error: null });
});

async function stamp(s, kind, filename) {
  if (kind === "avatar") await sql(`UPDATE ${FQ}.STUDENTS SET AVATAR_UPDATED_AT = IFF(? IS NULL, NULL, CURRENT_TIMESTAMP()) WHERE STUDENT_ID = ?`, [filename, s.id]);
  if (kind === "resume") await sql(`UPDATE ${FQ}.STUDENTS SET RESUME_NAME = ?, RESUME_UPLOADED_AT = IFF(? IS NULL, NULL, CURRENT_TIMESTAMP()) WHERE STUDENT_ID = ?`, [filename, filename, s.id]);
  if (kind === "logo") await sql(`UPDATE ${FQ}.ORGANIZATIONS SET LOGO_UPDATED_AT = IFF(? IS NULL, NULL, CURRENT_TIMESTAMP()) WHERE ORG_ID = ?`, [filename, s.id]);
}
