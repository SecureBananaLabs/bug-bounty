import { createNotification } from "./notificationService.js";

// TODO: replace in-memory stores with Prisma queries from @freelanceflow/db
const DAY = 24 * 60 * 60 * 1000;
const MAX_PAGE_SIZE = 50;

let state;

function daysAgo(days) {
  return new Date(Date.now() - days * DAY).toISOString();
}

function seed() {
  return {
    users: [
      { id: "usr_1", name: "Maya Chen", email: "maya@example.com", role: "freelancer", status: "active", trustScore: 92, joinedAt: daysAgo(400) },
      { id: "usr_2", name: "Jordan Lee", email: "jordan@example.com", role: "freelancer", status: "active", trustScore: 78, joinedAt: daysAgo(220) },
      { id: "usr_3", name: "Acme Corp", email: "ops@acme.example", role: "client", status: "active", trustScore: 85, joinedAt: daysAgo(310) },
      { id: "usr_4", name: "Sam Patel", email: "sam@example.com", role: "client", status: "suspended", trustScore: 34, joinedAt: daysAgo(90) },
      { id: "usr_5", name: "Riley Brooks", email: "riley@example.com", role: "freelancer", status: "active", trustScore: 61, joinedAt: daysAgo(45) },
      { id: "usr_6", name: "Nova Labs", email: "hello@nova.example", role: "client", status: "active", trustScore: 70, joinedAt: daysAgo(30) },
      { id: "usr_7", name: "Alex Kim", email: "alex@example.com", role: "freelancer", status: "banned", trustScore: 12, joinedAt: daysAgo(150) },
      { id: "usr_8", name: "Taylor Fox", email: "taylor@example.com", role: "client", status: "active", trustScore: 55, joinedAt: daysAgo(10) }
    ],
    jobs: [
      { id: "job_101", title: "Build an AI customer support widget", clientId: "usr_3", freelancerId: "usr_1", status: "in_progress" },
      { id: "job_102", title: "Migrate legacy API to Node.js", clientId: "usr_6", freelancerId: "usr_2", status: "in_progress" },
      { id: "job_103", title: "Design SaaS onboarding flows", clientId: "usr_3", freelancerId: null, status: "open" },
      { id: "job_104", title: "Crypto giveaway landing page", clientId: "usr_4", freelancerId: null, status: "open" },
      { id: "job_105", title: "Write 50 fake product reviews", clientId: "usr_8", freelancerId: null, status: "open" },
      { id: "job_106", title: "Mobile app QA pass", clientId: "usr_6", freelancerId: "usr_5", status: "completed" }
    ],
    flags: [
      { id: "flg_1", jobId: "job_104", source: "automated", reason: "Matches scam keyword rules", status: "pending", createdAt: daysAgo(2) },
      { id: "flg_2", jobId: "job_105", source: "report", reason: "Reported for soliciting fake reviews", status: "pending", createdAt: daysAgo(1) },
      { id: "flg_3", jobId: "job_103", source: "report", reason: "Budget appears unrealistic", status: "pending", createdAt: daysAgo(3) }
    ],
    disputes: [
      {
        id: "dsp_1",
        jobId: "job_102",
        clientId: "usr_6",
        freelancerId: "usr_2",
        status: "open",
        escalated: false,
        ruling: null,
        createdAt: daysAgo(4),
        thread: [
          { authorId: "usr_6", message: "The delivered API is missing the auth module.", at: daysAgo(4) },
          { authorId: "usr_2", message: "Auth was explicitly out of scope in the proposal.", at: daysAgo(3) }
        ],
        evidence: [
          { name: "proposal.pdf", url: "/uploads/dsp_1/proposal.pdf" },
          { name: "delivery-notes.md", url: "/uploads/dsp_1/delivery-notes.md" }
        ],
        transaction: { id: "pay_201", amount: 2800, currency: "USD", status: "held" }
      },
      {
        id: "dsp_2",
        jobId: "job_101",
        clientId: "usr_3",
        freelancerId: "usr_1",
        status: "under_review",
        escalated: false,
        ruling: null,
        createdAt: daysAgo(6),
        thread: [{ authorId: "usr_3", message: "Milestone 2 was delivered late.", at: daysAgo(6) }],
        evidence: [],
        transaction: { id: "pay_202", amount: 750, currency: "USD", status: "held" }
      },
      {
        id: "dsp_3",
        jobId: "job_106",
        clientId: "usr_6",
        freelancerId: "usr_5",
        status: "resolved",
        escalated: false,
        ruling: "favor_freelancer",
        createdAt: daysAgo(20),
        thread: [],
        evidence: [],
        transaction: { id: "pay_203", amount: 400, currency: "USD", status: "released" }
      }
    ],
    payments: [
      { id: "pay_201", platformFee: 280, createdAt: daysAgo(0) },
      { id: "pay_202", platformFee: 75, createdAt: daysAgo(0) },
      { id: "pay_203", platformFee: 40, createdAt: daysAgo(40) }
    ],
    controls: { registrations: true, jobPostings: true },
    auditLog: []
  };
}

export function resetAdminData() {
  state = seed();
}

resetAdminData();

class AdminError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

export function isAdminError(error) {
  return error instanceof AdminError;
}

function paginate(items, { page = 1, pageSize = 10 } = {}) {
  const size = Math.min(Math.max(Number(pageSize) || 10, 1), MAX_PAGE_SIZE);
  const total = items.length;
  const totalPages = Math.max(Math.ceil(total / size), 1);
  const current = Math.min(Math.max(Number(page) || 1, 1), totalPages);
  return {
    items: items.slice((current - 1) * size, current * size),
    page: current,
    pageSize: size,
    total,
    totalPages
  };
}

function inDateRange(value, from, to) {
  const time = new Date(value).getTime();
  if (from && time < new Date(from).getTime()) return false;
  if (to && time > new Date(to).getTime() + DAY - 1) return false;
  return true;
}

function findOrThrow(collection, id, label) {
  const item = collection.find((entry) => entry.id === id);
  if (!item) throw new AdminError(`${label} not found`, 404);
  return item;
}

function logAction(adminId, action, targetType, targetId, details = {}) {
  const entry = Object.freeze({
    id: `aud_${state.auditLog.length + 1}`,
    adminId,
    action,
    targetType,
    targetId,
    details: Object.freeze({ ...details }),
    createdAt: new Date().toISOString()
  });
  state.auditLog.push(entry);
  return entry;
}

function notify(userId, type, message) {
  return createNotification({ userId, type, message });
}

export async function getAdminMetrics() {
  const now = new Date();
  const buckets = [0, 20, 40, 60, 80].map((min) => ({
    range: `${min}-${min === 80 ? 100 : min + 19}`,
    count: 0
  }));
  for (const user of state.users) {
    buckets[Math.min(Math.floor(user.trustScore / 20), 4)].count += 1;
  }

  return {
    totalUsers: state.users.length,
    activeJobs: state.jobs.filter((job) => ["open", "in_progress"].includes(job.status)).length,
    openDisputes: state.disputes.filter((dispute) => dispute.status !== "resolved").length,
    flaggedListings: state.flags.filter((flag) => ["pending", "escalated"].includes(flag.status)).length,
    revenue: state.payments
      .filter((payment) => {
        const date = new Date(payment.createdAt);
        return date.getUTCFullYear() === now.getUTCFullYear() && date.getUTCMonth() === now.getUTCMonth();
      })
      .reduce((sum, payment) => sum + payment.platformFee, 0),
    trustDistribution: buckets,
    generatedAt: now.toISOString()
  };
}

export async function listUsers({ search, role, status, joinedFrom, joinedTo, page, pageSize } = {}) {
  const term = search?.trim().toLowerCase();
  const users = state.users.filter(
    (user) =>
      (!term || user.name.toLowerCase().includes(term) || user.email.toLowerCase().includes(term)) &&
      (!role || user.role === role) &&
      (!status || user.status === status) &&
      inDateRange(user.joinedAt, joinedFrom, joinedTo)
  );
  return paginate(users, { page, pageSize });
}

export async function getUserDetails(userId) {
  const user = findOrThrow(state.users, userId, "User");
  return {
    ...user,
    activeJobs: state.jobs.filter(
      (job) => (job.clientId === userId || job.freelancerId === userId) && job.status !== "completed"
    ),
    disputes: state.disputes
      .filter((dispute) => dispute.clientId === userId || dispute.freelancerId === userId)
      .map(({ id, jobId, status, ruling, createdAt }) => ({ id, jobId, status, ruling, createdAt }))
  };
}

const USER_TRANSITIONS = {
  suspend: { from: ["active"], to: "suspended" },
  reinstate: { from: ["suspended"], to: "active" },
  ban: { from: ["active", "suspended"], to: "banned" }
};

export async function updateUserStatus(adminId, userId, action, reason) {
  const user = findOrThrow(state.users, userId, "User");
  const transition = USER_TRANSITIONS[action];
  if (!transition.from.includes(user.status)) {
    throw new AdminError(`Cannot ${action} a user who is ${user.status}`, 409);
  }
  const previous = user.status;
  user.status = transition.to;
  logAction(adminId, `user.${action}`, "user", userId, { from: previous, to: user.status, reason });
  notify(userId, "account_status", `Your account status changed to ${user.status}.${reason ? ` Reason: ${reason}` : ""}`);
  return user;
}

function withJob(flag) {
  const job = state.jobs.find((entry) => entry.id === flag.jobId);
  return { ...flag, jobTitle: job?.title ?? null, postedBy: job?.clientId ?? null };
}

export async function listModerationQueue({ status, page, pageSize } = {}) {
  const flags = state.flags.filter((flag) =>
    status ? flag.status === status : ["pending", "escalated"].includes(flag.status)
  );
  return paginate(flags.map(withJob), { page, pageSize });
}

export async function moderateListing(adminId, flagId, decision, reason) {
  const flag = findOrThrow(state.flags, flagId, "Flagged listing");
  const allowed = decision === "escalate" ? ["pending"] : ["pending", "escalated"];
  if (!allowed.includes(flag.status)) {
    throw new AdminError(`Cannot ${decision} a listing that is ${flag.status}`, 409);
  }
  if (decision === "reject" && !reason?.trim()) {
    throw new AdminError("A reason is required to reject a listing");
  }

  const statusByDecision = { approve: "approved", reject: "rejected", escalate: "escalated" };
  flag.status = statusByDecision[decision];
  flag.decisionReason = reason ?? null;

  const job = state.jobs.find((entry) => entry.id === flag.jobId);
  if (job && decision === "reject") {
    job.status = "cancelled";
    notify(job.clientId, "listing_rejected", `Your listing "${job.title}" was rejected. Reason: ${reason}`);
  }
  logAction(adminId, `listing.${decision}`, "job", flag.jobId, { flagId, reason });
  return withJob(flag);
}

export async function listDisputes({ status, page, pageSize } = {}) {
  const disputes = state.disputes
    .filter((dispute) => !status || dispute.status === status)
    .map(({ thread, evidence, ...summary }) => summary);
  return paginate(disputes, { page, pageSize });
}

export async function getDispute(disputeId) {
  return findOrThrow(state.disputes, disputeId, "Dispute");
}

export async function ruleOnDispute(adminId, disputeId, ruling, note) {
  const dispute = findOrThrow(state.disputes, disputeId, "Dispute");
  if (dispute.status === "resolved") {
    throw new AdminError("Dispute is already resolved", 409);
  }

  if (ruling === "escalate") {
    dispute.status = "under_review";
    dispute.escalated = true;
  } else {
    dispute.status = "resolved";
    dispute.ruling = ruling;
    dispute.transaction.status = ruling === "favor_freelancer" ? "released" : "refunded";
  }

  logAction(adminId, `dispute.${ruling}`, "dispute", disputeId, { note, status: dispute.status });
  const message = `Dispute ${disputeId} update: ${ruling.replace("_", " ")} (status: ${dispute.status}).${note ? ` Note: ${note}` : ""}`;
  notify(dispute.clientId, "dispute_ruling", message);
  notify(dispute.freelancerId, "dispute_ruling", message);
  return dispute;
}

export async function getPlatformControls() {
  return { ...state.controls };
}

export function isPlatformControlEnabled(key) {
  return state.controls[key] !== false;
}

export async function setPlatformControl(adminId, key, enabled) {
  state.controls[key] = enabled;
  logAction(adminId, "control.toggle", "control", key, { enabled });
  return { ...state.controls };
}

export async function listAuditLog({ adminId, action, from, to, page, pageSize } = {}) {
  const entries = state.auditLog
    .filter(
      (entry) =>
        (!adminId || entry.adminId === adminId) &&
        (!action || entry.action.startsWith(action)) &&
        inDateRange(entry.createdAt, from, to)
    )
    .reverse();
  return paginate(entries, { page, pageSize });
}
