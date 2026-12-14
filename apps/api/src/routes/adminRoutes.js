import { Router } from "express";
import {
  getAuditLog,
  getControls,
  getDisputeDetails,
  getDisputes,
  getModerationQueue,
  getUser,
  getUsers,
  metrics,
  patchControl,
  patchUserStatus,
  postDisputeRuling,
  postModerationDecision
} from "../controllers/adminController.js";
import { authMiddleware, requireRole } from "../middleware/auth.js";

export const adminRoutes = Router();

adminRoutes.use(authMiddleware, requireRole("admin"));
adminRoutes.get("/metrics", metrics);
adminRoutes.get("/users", getUsers);
adminRoutes.get("/users/:id", getUser);
adminRoutes.patch("/users/:id/status", patchUserStatus);
adminRoutes.get("/moderation", getModerationQueue);
adminRoutes.post("/moderation/:id/decision", postModerationDecision);
adminRoutes.get("/disputes", getDisputes);
adminRoutes.get("/disputes/:id", getDisputeDetails);
adminRoutes.post("/disputes/:id/ruling", postDisputeRuling);
adminRoutes.get("/controls", getControls);
adminRoutes.patch("/controls/:key", patchControl);
adminRoutes.get("/audit-log", getAuditLog);
