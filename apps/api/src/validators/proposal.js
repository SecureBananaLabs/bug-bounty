import { z } from "zod";

export const createProposalSchema = z.object({
  coverLetter: z.string().min(1),
  bidAmount: z.number().nonnegative(),
  estDuration: z.string().min(1),
  jobId: z.string().min(1),
  freelancerId: z.string().min(1),
});
