import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { opportunityByExternalId, opportunityExternalIds, requireServer, studentByExternalId } from "./lib/guards";

/** Saved opportunity external IDs for one student, newest first (reactive). */
export const listForStudent = query({
  args: { serverKey: v.string(), studentId: v.string() },
  handler: async (ctx, { serverKey, studentId }) => {
    requireServer(serverKey);
    const s = await studentByExternalId(ctx, studentId);
    const rows = await ctx.db
      .query("savedOpportunities")
      .withIndex("by_student", (q) => q.eq("studentId", s._id))
      .order("desc")
      .take(200);
    const ids = await opportunityExternalIds(ctx, rows.map((r) => r.opportunityId));
    return rows.map((r) => ({ opportunityId: ids.get(r.opportunityId) ?? "", savedAt: r.savedAt })).filter((r) => r.opportunityId);
  },
});

export const save = mutation({
  args: { serverKey: v.string(), studentId: v.string(), opportunityId: v.string() },
  handler: async (ctx, { serverKey, studentId, opportunityId }) => {
    requireServer(serverKey);
    const s = await studentByExternalId(ctx, studentId);
    const o = await opportunityByExternalId(ctx, opportunityId);
    const existing = await ctx.db
      .query("savedOpportunities")
      .withIndex("by_student_opportunity", (q) => q.eq("studentId", s._id).eq("opportunityId", o._id))
      .unique();
    if (existing) return { saved: true, created: false };
    await ctx.db.insert("savedOpportunities", { studentId: s._id, opportunityId: o._id, savedAt: Date.now() });
    await ctx.db.insert("notifications", {
      studentId: s._id, kind: "saved", opportunityId: o._id, read: false, createdAt: Date.now(),
      message: `Saved "${o.title}" - deadline ${o.deadline}`,
    });
    return { saved: true, created: true };
  },
});

export const remove = mutation({
  args: { serverKey: v.string(), studentId: v.string(), opportunityId: v.string() },
  handler: async (ctx, { serverKey, studentId, opportunityId }) => {
    requireServer(serverKey);
    const s = await studentByExternalId(ctx, studentId);
    const o = await opportunityByExternalId(ctx, opportunityId);
    const existing = await ctx.db
      .query("savedOpportunities")
      .withIndex("by_student_opportunity", (q) => q.eq("studentId", s._id).eq("opportunityId", o._id))
      .unique();
    if (existing) await ctx.db.delete(existing._id);
    return { saved: false };
  },
});
