import { z } from "zod";

export const createJobSchema = z.object({
  // Upper bounds matter as much as lower ones: express.json() accepts bodies
  // up to 100 kb, so without a maximum a single request could store a ~99 kb
  // title. Jobs are kept in a module-level array and never evicted, so
  // repeated oversized requests grow process memory without bound.
  title: z.string().min(4).max(200),
  description: z.string().min(10).max(5000),
  budgetMin: z.number().nonnegative(),
  budgetMax: z.number().nonnegative(),
  categoryId: z.string().min(1).max(64),
  skills: z.array(z.string().min(1).max(40)).max(30).default([])
});

export const updateJobSchema = createJobSchema.partial();
