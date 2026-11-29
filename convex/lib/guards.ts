import { ConvexError } from "convex/values";
import type { QueryCtx } from "../_generated/server";
import type { Doc, Id } from "../_generated/dataModel";

/**
 * PathBridge functions are called only by the trusted PathBridge server (Streamlit backend),
 * never directly from browsers. Every public function requires the server secret, which lives in
 * the Convex deployment env (PATHBRIDGE_SERVER_SECRET) and in the server's private .env.local.
 */
export function requireServer(serverKey: string): void {
  const expected = process.env.PATHBRIDGE_SERVER_SECRET;
  if (!expected || expected.length < 32) {
    throw new ConvexError("Server secret is not configured on this deployment");
  }
  let diff = serverKey.length ^ expected.length;
  for (let i = 0; i < expected.length; i++) {
    diff |= (serverKey.charCodeAt(i) || 0) ^ expected.charCodeAt(i);
  }
  if (diff !== 0) throw new ConvexError("Unauthorized");
}

const ID_RE = /^[A-Z]{2,4}-[A-Z0-9-]{3,24}$/;

export function checkExternalId(id: string, label = "id"): string {
  if (!ID_RE.test(id)) throw new ConvexError(`Invalid ${label}`);
  return id;
}

export function clean(value: string, max: number): string {
  return value.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, " ").trim().slice(0, max);
}

export function cleanList(values: string[], maxItems = 40, maxLen = 60): string[] {
  const out: string[] = [];
  for (const raw of values) {
    const s = clean(raw, maxLen);
    if (s && !out.some((x) => x.toLowerCase() === s.toLowerCase())) out.push(s);
    if (out.length >= maxItems) break;
  }
  return out;
}

export async function studentByExternalId(ctx: QueryCtx, externalId: string): Promise<Doc<"students">> {
  const s = await ctx.db
    .query("students")
    .withIndex("by_externalId", (q) => q.eq("externalId", checkExternalId(externalId, "student id")))
    .unique();
  if (!s) throw new ConvexError("Student not found");
  return s;
}

export async function opportunityByExternalId(ctx: QueryCtx, externalId: string): Promise<Doc<"opportunities">> {
  const o = await ctx.db
    .query("opportunities")
    .withIndex("by_externalId", (q) => q.eq("externalId", checkExternalId(externalId, "opportunity id")))
    .unique();
  if (!o) throw new ConvexError("Opportunity not found");
  return o;
}

export async function opportunityExternalIds(
  ctx: QueryCtx,
  ids: Id<"opportunities">[],
): Promise<Map<Id<"opportunities">, string>> {
  const map = new Map<Id<"opportunities">, string>();
  for (const id of ids) {
    const o = await ctx.db.get(id);
    if (o) map.set(id, o.externalId);
  }
  return map;
}
