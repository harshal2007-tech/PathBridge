import { v } from "convex/values";
import { mutation } from "./_generated/server";
import { checkExternalId, clean, cleanList, requireServer } from "./lib/guards";

const opportunityInput = v.object({
  externalId: v.string(),
  title: v.string(),
  organization: v.string(),
  category: v.string(),
  description: v.string(),
  location: v.string(),
  mode: v.string(),
  deadline: v.string(),
  startDate: v.optional(v.string()),
  stipend: v.string(),
  requiredSkills: v.array(v.string()),
  tags: v.array(v.string()),
  eligibleEducation: v.array(v.string()),
  minCgpa: v.optional(v.number()),
  minGradYear: v.optional(v.number()),
  maxGradYear: v.optional(v.number()),
  applyUrl: v.string(),
  isDemoData: v.boolean(),
});

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Idempotent upsert of the (demo) opportunity catalog, synced from Snowflake/seed data by the server. */
export const upsertOpportunities = mutation({
  args: { serverKey: v.string(), items: v.array(opportunityInput) },
  handler: async (ctx, { serverKey, items }) => {
    requireServer(serverKey);
    if (items.length > 100) throw new Error("Too many items per batch");
    let created = 0;
    for (const it of items) {
      checkExternalId(it.externalId, "opportunity id");
      if (!DATE_RE.test(it.deadline) || (it.startDate && !DATE_RE.test(it.startDate))) throw new Error("Invalid date");
      if (!it.applyUrl.startsWith("https://")) throw new Error("Apply URL must be https");
      const doc = {
        ...it,
        title: clean(it.title, 200),
        description: clean(it.description, 4000),
        requiredSkills: cleanList(it.requiredSkills),
        tags: cleanList(it.tags),
        searchText: [it.title, it.organization, it.category, it.description, it.location, it.mode,
          it.requiredSkills.join(" "), it.tags.join(" ")].join(" ").slice(0, 8000),
      };
      const existing = await ctx.db
        .query("opportunities")
        .withIndex("by_externalId", (q) => q.eq("externalId", it.externalId))
        .unique();
      if (existing) await ctx.db.patch(existing._id, doc);
      else {
        await ctx.db.insert("opportunities", doc);
        created++;
      }
    }
    return { received: items.length, created };
  },
});
