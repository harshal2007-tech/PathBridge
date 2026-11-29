import { v } from "convex/values";
import { query } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import { clean, opportunityByExternalId, requireServer } from "./lib/guards";

export function publicOpportunity(o: Doc<"opportunities">) {
  const { searchText: _s, _creationTime: _c, ...rest } = o;
  return rest;
}

/** Full catalog ordered by deadline (small demo catalog; bounded with take). */
export const list = query({
  args: { serverKey: v.string() },
  handler: async (ctx, { serverKey }) => {
    requireServer(serverKey);
    const rows = await ctx.db.query("opportunities").withIndex("by_deadline").take(500);
    return rows.map(publicOpportunity);
  },
});

export const get = query({
  args: { serverKey: v.string(), opportunityId: v.string() },
  handler: async (ctx, { serverKey, opportunityId }) => {
    requireServer(serverKey);
    return publicOpportunity(await opportunityByExternalId(ctx, opportunityId));
  },
});

/** Server-side search & filter: full-text search index + category/mode/skill/deadline filters. */
export const search = query({
  args: {
    serverKey: v.string(),
    text: v.optional(v.string()),
    categories: v.optional(v.array(v.string())),
    modes: v.optional(v.array(v.string())),
    skills: v.optional(v.array(v.string())),
    openOnDate: v.optional(v.string()), // YYYY-MM-DD; hides closed opportunities
    sort: v.optional(v.union(v.literal("deadline_asc"), v.literal("deadline_desc"))),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    requireServer(args.serverKey);
    const text = args.text ? clean(args.text, 200) : "";
    const limit = Math.min(Math.max(args.limit ?? 100, 1), 200);
    let rows: Doc<"opportunities">[];
    if (text) {
      rows = await ctx.db
        .query("opportunities")
        .withSearchIndex("search_text", (q) => q.search("searchText", text))
        .take(200);
    } else {
      rows = await ctx.db.query("opportunities").withIndex("by_deadline").take(500);
    }
    const cats = new Set(args.categories ?? []);
    const modes = new Set(args.modes ?? []);
    const skills = new Set((args.skills ?? []).map((s) => s.toLowerCase()));
    const out = rows.filter(
      (o) =>
        (!cats.size || cats.has(o.category)) &&
        (!modes.size || modes.has(o.mode)) &&
        (!skills.size || o.requiredSkills.some((s) => skills.has(s.toLowerCase()))) &&
        (!args.openOnDate || o.deadline >= args.openOnDate),
    );
    out.sort((a, b) => (args.sort === "deadline_desc" ? b.deadline.localeCompare(a.deadline) : a.deadline.localeCompare(b.deadline)));
    return out.slice(0, limit).map(publicOpportunity);
  },
});
