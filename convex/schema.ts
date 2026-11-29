import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export const applicationStatus = v.union(
  v.literal("Interested"),
  v.literal("Saved"),
  v.literal("Applied"),
  v.literal("Interview"),
  v.literal("Selected"),
  v.literal("Rejected"),
);

export default defineSchema({
  students: defineTable({
    externalId: v.string(), // e.g. STU-DEMO-001 (shared with Snowflake STUDENTS.STUDENT_ID)
    fullName: v.string(),
    email: v.optional(v.string()),
    educationLevel: v.string(),
    fieldOfStudy: v.string(),
    institution: v.string(),
    graduationYear: v.number(),
    cgpa: v.number(),
    location: v.string(),
    skills: v.array(v.string()),
    careerGoal: v.string(),
    updatedAt: v.number(),
  })
    .index("by_externalId", ["externalId"])
    .index("by_email", ["email"]),

  studentInterests: defineTable({
    studentId: v.id("students"),
    interest: v.string(),
  })
    .index("by_student", ["studentId"])
    .index("by_interest", ["interest"]),

  opportunities: defineTable({
    externalId: v.string(), // e.g. OPP-001 (shared with Snowflake OPPORTUNITIES)
    title: v.string(),
    organization: v.string(),
    category: v.string(),
    description: v.string(),
    location: v.string(),
    mode: v.string(),
    deadline: v.string(), // ISO date YYYY-MM-DD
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
    searchText: v.string(),
  })
    .index("by_externalId", ["externalId"])
    .index("by_deadline", ["deadline"])
    .index("by_category_deadline", ["category", "deadline"])
    .searchIndex("search_text", { searchField: "searchText", filterFields: ["category", "mode"] }),

  savedOpportunities: defineTable({
    studentId: v.id("students"),
    opportunityId: v.id("opportunities"),
    savedAt: v.number(),
  })
    .index("by_student", ["studentId"])
    .index("by_student_opportunity", ["studentId", "opportunityId"]),

  applications: defineTable({
    studentId: v.id("students"),
    opportunityId: v.id("opportunities"),
    status: applicationStatus,
    notes: v.string(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_student", ["studentId"])
    .index("by_student_opportunity", ["studentId", "opportunityId"])
    .index("by_student_status", ["studentId", "status"]),

  aiInteractions: defineTable({
    studentId: v.id("students"),
    question: v.string(),
    response: v.string(),
    engine: v.string(),
    opportunityIds: v.array(v.string()),
    createdAt: v.number(),
  }).index("by_student", ["studentId"]),

  notifications: defineTable({
    studentId: v.id("students"),
    kind: v.string(),
    message: v.string(),
    opportunityId: v.optional(v.id("opportunities")),
    read: v.boolean(),
    createdAt: v.number(),
  })
    .index("by_student", ["studentId"])
    .index("by_student_read", ["studentId", "read"]),
});
