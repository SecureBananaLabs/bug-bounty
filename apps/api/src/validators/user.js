import { z } from "zod";

export const createUserSchema = z.object({
  email: z.string().email(),
  fullName: z.string().trim().min(1),
  bio: z.string().optional(),
  role: z.enum(["client", "freelancer"]).default("client")
});
