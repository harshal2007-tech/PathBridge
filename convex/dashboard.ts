import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { checkExternalId, clean, requireServer, studentByExternalId } from "./lib/guards";

const STATUSES = ["Interested", "Saved", "Applied", "Interview", "Selected", "Rejected"] as const;

/** Live dashboard statistics for one student (reactive subscription target). */
export const stats = query({
  args: { serverKey: v.string(), studentId: v.string(), today: v.string() },
  handler: async (ctx, { serverKey, studentId, today }) => {
    requireServer(serverKey);
    const s = await studentByExternalId(ctx, studentId);
    const [saved, apps, unread, open] = await Promise.all([
      ctx.db.query("savedOpportunities").withIndex("by_student", (q) => q.eq("studentId", s._id)).take(500),
      ctx.db.query("applications").withIndex("by_student", (q) => q.eq("studentId", s._id)).take(500),
      ctx.db.query("notifications").withIndex("by_student_read", (q) => q.eq("studentId", s._id).eq("read", false)).take(100),
      ctx.db.query("opportunities").withIndex("by_deadline", (q) => q.gte("deadline", today)).take(500),
    ]);
    const byStatus = Object.fromEntries(STATUSES.map((st) => [st, apps.filter((a) => a.status === st).length]));
    const in30 = new Date(Date.parse(today) + 30 * 86400000).toISOString().slice(0, 10);
    const savedIds = new Set(saved.map((x) => x.opportunityId));
    const appIds = new Set(apps.map((x) => x.opportunityId));
    const urgent = open.filter((o) => o.deadline <= in30 && (savedIds.has(o._id) || appIds.has(o._id))).length;
    return {
      savedCount: saved.length,
      applicationCount: apps.length,
      activeApplications: apps.filter((a) => a.status !== "Rejected").length,
      byStatus,
      openOpportunities: open.length,
      urgentDeadlines: urgent,
      unreadNotifications: unread.length,
      lastActivity: Math.max(0, ...saved.map((x) => x.savedAt), ...apps.map((x) => x.updatedAt)),
    };
  },
});

export const notifications = query({
  args: { serverKey: v.string(), studentId: v.string(), limit: v.optional(v.number()) },
  handler: async (ctx, { serverKey, studentId, limit }) => {
    requireServer(serverKey);
    const s = await studentByExternalId(ctx, studentId);
    const rows = await ctx.db
      .query("notifications")
      .withIndex("by_student", (q) => q.eq("studentId", s._id))
      .order("desc")
      .take(Math.min(limit ?? 10, 50));
    return rows.map((n) => ({ id: n._id, kind: n.kind, message: n.message, read: n.read, createdAt: n.createdAt }));
  },
});

export const markNotificationsRead = mutation({
  args: { serverKey: v.string(), studentId: v.string() },
  handler: async (ctx, { serverKey, studentId }) => {
    requireServer(serverKey);
    const s = await studentByExternalId(ctx, studentId);
    const rows = await ctx.db
      .query("notifications")
      .withIndex("by_student_read", (q) => q.eq("studentId", s._id).eq("read", false))
      .take(100);
    for (const n of rows) await ctx.db.patch(n._id, { read: true });
    return { updated: rows.length };
  },
});

/** Records an AI assistant exchange (the AI itself runs in Snowflake Cortex). */
export const logInteraction = mutation({
  args: {
    serverKey: v.string(),
    studentId: v.string(),
    question: v.string(),
    response: v.string(),
    engine: v.string(),
    opportunityIds: v.array(v.string()),
  },
  handler: async (ctx, args) => {
    requireServer(args.serverKey);
    const s = await studentByExternalId(ctx, args.studentId);
    await ctx.db.insert("aiInteractions", {
      studentId: s._id,
      question: clean(args.question, 2000),
      response: clean(args.response, 16000),
      engine: clean(args.engine, 40),
      opportunityIds: args.opportunityIds.slice(0, 20).map((id) => checkExternalId(id, "opportunity id")),
      createdAt: Date.now(),
    });
    return { ok: true };
  },
});

/**
 * Compact, privacy-minimized profile + activity context that the server passes to Snowflake Cortex
 * for personalized recommendations and eligibility explanations. No email or internal IDs.
 */
export const aiContext = query({
  args: { serverKey: v.string(), studentId: v.string() },
  handler: async (ctx, { serverKey, studentId }) => {
    requireServer(serverKey);
    const s = await studentByExternalId(ctx, studentId);
    const interests = await ctx.db.query("studentInterests").withIndex("by_student", (q) => q.eq("studentId", s._id)).collect();
    const apps = await ctx.db.query("applications").withIndex("by_student", (q) => q.eq("studentId", s._id)).take(100);
    const saved = await ctx.db.query("savedOpportunities").withIndex("by_student", (q) => q.eq("studentId", s._id)).take(100);
    return {
      educationLevel: s.educationLevel, fieldOfStudy: s.fieldOfStudy, graduationYear: s.graduationYear, cgpa: s.cgpa,
      location: s.location, skills: s.skills, interests: interests.map((i) => i.interest), careerGoal: s.careerGoal,
      savedCount: saved.length, applicationStatuses: apps.map((a) => a.status),
    };
  },
});
