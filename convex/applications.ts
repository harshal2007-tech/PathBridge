import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { applicationStatus } from "./schema";
import { clean, opportunityByExternalId, opportunityExternalIds, requireServer, studentByExternalId } from "./lib/guards";

/** Applications for one student (reactive; drives the Kanban tracker). */
export const listForStudent = query({
  args: { serverKey: v.string(), studentId: v.string() },
  handler: async (ctx, { serverKey, studentId }) => {
    requireServer(serverKey);
    const s = await studentByExternalId(ctx, studentId);
    const rows = await ctx.db
      .query("applications")
      .withIndex("by_student", (q) => q.eq("studentId", s._id))
      .take(500);
    const ids = await opportunityExternalIds(ctx, rows.map((r) => r.opportunityId));
    return rows
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .map((r) => ({
        applicationId: r._id,
        opportunityId: ids.get(r.opportunityId) ?? "",
        status: r.status,
        notes: r.notes,
        createdAt: r.createdAt,
        updatedAt: r.updatedAt,
      }));
  },
});

export const create = mutation({
  args: {
    serverKey: v.string(),
    studentId: v.string(),
    opportunityId: v.string(),
    status: v.optional(applicationStatus),
    notes: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    requireServer(args.serverKey);
    const s = await studentByExternalId(ctx, args.studentId);
    const o = await opportunityByExternalId(ctx, args.opportunityId);
    const existing = await ctx.db
      .query("applications")
      .withIndex("by_student_opportunity", (q) => q.eq("studentId", s._id).eq("opportunityId", o._id))
      .unique();
    if (existing) return { applicationId: existing._id, created: false };
    const now = Date.now();
    const id = await ctx.db.insert("applications", {
      studentId: s._id, opportunityId: o._id, status: args.status ?? "Interested",
      notes: clean(args.notes ?? "", 2000), createdAt: now, updatedAt: now,
    });
    await ctx.db.insert("notifications", {
      studentId: s._id, kind: "application", opportunityId: o._id, read: false, createdAt: now,
      message: `Tracking "${o.title}" - apply before ${o.deadline}`,
    });
    return { applicationId: id, created: true };
  },
});

/** Update status/notes. Enforces that the application belongs to the calling student. */
export const updateStatus = mutation({
  args: {
    serverKey: v.string(),
    studentId: v.string(),
    applicationId: v.string(),
    status: applicationStatus,
    notes: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    requireServer(args.serverKey);
    const s = await studentByExternalId(ctx, args.studentId);
    const appId = ctx.db.normalizeId("applications", args.applicationId);
    const app = appId ? await ctx.db.get(appId) : null;
    if (!app || app.studentId !== s._id) throw new ConvexError("Application not found");
    const patch: { status: typeof args.status; updatedAt: number; notes?: string } = {
      status: args.status, updatedAt: Date.now(),
    };
    if (args.notes !== undefined) patch.notes = clean(args.notes, 2000);
    await ctx.db.patch(app._id, patch);
    if (app.status !== args.status) {
      await ctx.db.insert("notifications", {
        studentId: s._id, kind: "status", opportunityId: app.opportunityId, read: false, createdAt: Date.now(),
        message: `Application moved from ${app.status} to ${args.status}`,
      });
    }
    return { ok: true };
  },
});

export const remove = mutation({
  args: { serverKey: v.string(), studentId: v.string(), applicationId: v.string() },
  handler: async (ctx, args) => {
    requireServer(args.serverKey);
    const s = await studentByExternalId(ctx, args.studentId);
    const appId = ctx.db.normalizeId("applications", args.applicationId);
    const app = appId ? await ctx.db.get(appId) : null;
    if (!app || app.studentId !== s._id) throw new ConvexError("Application not found");
    await ctx.db.delete(app._id);
    return { ok: true };
  },
});
