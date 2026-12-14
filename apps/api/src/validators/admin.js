import { z } from "zod";

const pagination = {
  page: z.coerce.number().int().min(1).optional(),
  pageSize: z.coerce.number().int().min(1).max(50).optional()
};

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}/, "Expected an ISO date").optional();

export const userQuerySchema = z.object({
  ...pagination,
  search: z.string().max(100).optional(),
  role: z.enum(["client", "freelancer", "admin"]).optional(),
  status: z.enum(["active", "suspended", "banned"]).optional(),
  joinedFrom: isoDate,
  joinedTo: isoDate
});

export const userStatusSchema = z.object({
  action: z.enum(["suspend", "reinstate", "ban"]),
  reason: z.string().max(500).optional()
});

export const moderationQuerySchema = z.object({
  ...pagination,
  status: z.enum(["pending", "approved", "rejected", "escalated"]).optional()
});

export const moderationDecisionSchema = z.object({
  decision: z.enum(["approve", "reject", "escalate"]),
  reason: z.string().max(500).optional()
});

export const disputeQuerySchema = z.object({
  ...pagination,
  status: z.enum(["open", "under_review", "resolved"]).optional()
});

export const disputeRulingSchema = z.object({
  ruling: z.enum(["favor_client", "favor_freelancer", "refund", "escalate"]),
  note: z.string().max(1000).optional()
});

export const controlKeySchema = z.enum(["registrations", "jobPostings"]);

export const controlToggleSchema = z.object({
  enabled: z.boolean()
});

export const auditQuerySchema = z.object({
  ...pagination,
  adminId: z.string().max(100).optional(),
  action: z.string().max(100).optional(),
  from: isoDate,
  to: isoDate
});
