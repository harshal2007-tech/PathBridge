import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import type { QueryCtx } from "./_generated/server";
import { checkExternalId, clean, cleanList, requireServer, studentByExternalId } from "./lib/guards";

const EDUCATION = ["High School", "Undergraduate", "Postgraduate", "Graduate"];

export const profileFields = {
  fullName: v.string(),
  email: v.optional(v.string()),
  educationLevel: v.string(),
  fieldOfStudy: v.string(),
  institution: v.string(),
  graduationYear: v.number(),
  cgpa: v.number(),
  location: v.string(),
  skills: v.array(v.string()),
  interests: v.array(v.string()),
  careerGoal: v.string(),
};

async function withInterests(ctx: QueryCtx, s: Doc<"students">) {
  const rows = await ctx.db
    .query("studentInterests")
    .withIndex("by_student", (q) => q.eq("studentId", s._id))
    .collect();
  return { ...s, interests: rows.map((r) => r.interest) };
}

export const get = query({
  args: { serverKey: v.string(), studentId: v.string() },
  handler: async (ctx, { serverKey, studentId }) => {
    requireServer(serverKey);
    const s = await ctx.db
      .query("students")
      .withIndex("by_externalId", (q) => q.eq("externalId", checkExternalId(studentId, "student id")))
      .unique();
    return s ? await withInterests(ctx, s) : null;
  },
});

export const list = query({
  args: { serverKey: v.string() },
  handler: async (ctx, { serverKey }) => {
    requireServer(serverKey);
    const all = await ctx.db.query("students").take(200);
    return all
      .map((s) => ({ externalId: s.externalId, fullName: s.fullName }))
      .sort((a, b) => a.fullName.localeCompare(b.fullName));
  },
});

/** Create or update a student profile (validated). */
export const upsert = mutation({
  args: { serverKey: v.string(), studentId: v.string(), ...profileFields },
  handler: async (ctx, args) => {
    requireServer(args.serverKey);
    const externalId = checkExternalId(args.studentId, "student id");
    const fullName = clean(args.fullName, 120);
    if (!fullName) throw new Error("Full name is required");
    const email = args.email ? clean(args.email, 200).toLowerCase() : undefined;
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Invalid email");
    if (!EDUCATION.includes(args.educationLevel)) throw new Error("Invalid education level");
    if (!Number.isInteger(args.graduationYear) || args.graduationYear < 2000 || args.graduationYear > 2040)
      throw new Error("Invalid graduation year");
    if (!(args.cgpa >= 0 && args.cgpa <= 10)) throw new Error("CGPA must be between 0 and 10");

    const doc = {
      externalId,
      fullName,
      email,
      educationLevel: args.educationLevel,
      fieldOfStudy: clean(args.fieldOfStudy, 120),
      institution: clean(args.institution, 200),
      graduationYear: args.graduationYear,
      cgpa: Math.round(args.cgpa * 100) / 100,
      location: clean(args.location, 120),
      skills: cleanList(args.skills),
      careerGoal: clean(args.careerGoal, 500),
      updatedAt: Date.now(),
    };
    const existing = await ctx.db
      .query("students")
      .withIndex("by_externalId", (q) => q.eq("externalId", externalId))
      .unique();
    const id = existing ? (await ctx.db.patch(existing._id, doc), existing._id) : await ctx.db.insert("students", doc);

    // Replace interests (normalized child table)
    const old = await ctx.db
      .query("studentInterests")
      .withIndex("by_student", (q) => q.eq("studentId", id))
      .collect();
    for (const r of old) await ctx.db.delete(r._id);
    for (const interest of cleanList(args.interests)) {
      await ctx.db.insert("studentInterests", { studentId: id, interest });
    }
    if (!existing) {
      await ctx.db.insert("notifications", {
        studentId: id, kind: "welcome", message: "Welcome to PathBridge! Your profile is ready.",
        read: false, createdAt: Date.now(),
      });
    }
    return { studentId: externalId, created: !existing };
  },
});

/** Ensures the student exists; used by other modules. */
export const exists = query({
  args: { serverKey: v.string(), studentId: v.string() },
  handler: async (ctx, { serverKey, studentId }) => {
    requireServer(serverKey);
    await studentByExternalId(ctx, studentId);
    return true;
  },
});
