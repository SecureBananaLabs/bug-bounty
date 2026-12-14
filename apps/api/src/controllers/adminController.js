import { fail, ok } from "../utils/response.js";
import {
  getAdminMetrics,
  getDispute,
  getPlatformControls,
  getUserDetails,
  isAdminError,
  listAuditLog,
  listDisputes,
  listModerationQueue,
  listUsers,
  moderateListing,
  ruleOnDispute,
  setPlatformControl,
  updateUserStatus
} from "../services/adminService.js";
import {
  auditQuerySchema,
  controlKeySchema,
  controlToggleSchema,
  disputeQuerySchema,
  disputeRulingSchema,
  moderationDecisionSchema,
  moderationQuerySchema,
  userQuerySchema,
  userStatusSchema
} from "../validators/admin.js";

function handle(action) {
  return async (req, res, next) => {
    try {
      return await action(req, res);
    } catch (error) {
      if (error?.name === "ZodError") {
        return fail(res, error.issues.map((issue) => issue.message).join("; "), 400);
      }
      if (isAdminError(error)) {
        return fail(res, error.message, error.status);
      }
      return next(error);
    }
  };
}

export const metrics = handle(async (req, res) => ok(res, await getAdminMetrics()));

export const getUsers = handle(async (req, res) => ok(res, await listUsers(userQuerySchema.parse(req.query))));

export const getUser = handle(async (req, res) => ok(res, await getUserDetails(req.params.id)));

export const patchUserStatus = handle(async (req, res) => {
  const { action, reason } = userStatusSchema.parse(req.body);
  return ok(res, await updateUserStatus(req.user.sub, req.params.id, action, reason));
});

export const getModerationQueue = handle(async (req, res) =>
  ok(res, await listModerationQueue(moderationQuerySchema.parse(req.query)))
);

export const postModerationDecision = handle(async (req, res) => {
  const { decision, reason } = moderationDecisionSchema.parse(req.body);
  return ok(res, await moderateListing(req.user.sub, req.params.id, decision, reason));
});

export const getDisputes = handle(async (req, res) =>
  ok(res, await listDisputes(disputeQuerySchema.parse(req.query)))
);

export const getDisputeDetails = handle(async (req, res) => ok(res, await getDispute(req.params.id)));

export const postDisputeRuling = handle(async (req, res) => {
  const { ruling, note } = disputeRulingSchema.parse(req.body);
  return ok(res, await ruleOnDispute(req.user.sub, req.params.id, ruling, note));
});

export const getControls = handle(async (req, res) => ok(res, await getPlatformControls()));

export const patchControl = handle(async (req, res) => {
  const key = controlKeySchema.parse(req.params.key);
  const { enabled } = controlToggleSchema.parse(req.body);
  return ok(res, await setPlatformControl(req.user.sub, key, enabled));
});

export const getAuditLog = handle(async (req, res) =>
  ok(res, await listAuditLog(auditQuerySchema.parse(req.query)))
);
