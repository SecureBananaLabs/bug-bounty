import { fail, ok } from "../utils/response.js";
import { createJobSchema } from "../validators/job.js";
import { createJob, listJobs } from "../services/jobService.js";
import { isPlatformControlEnabled } from "../services/adminService.js";

export async function getJobs(req, res) {
  return ok(res, await listJobs());
}

export async function postJob(req, res) {
  if (!isPlatformControlEnabled("jobPostings")) {
    return fail(res, "New job postings are currently disabled", 403);
  }
  const payload = createJobSchema.parse(req.body);
  return ok(res, await createJob(payload), 201);
}
