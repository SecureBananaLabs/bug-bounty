import test from "node:test";
import assert from "node:assert/strict";
import { createJobSchema } from "../validators/job.js";

const validPayload = {
  title: "Build a landing page",
  description: "We need a responsive landing page with a contact form.",
  budgetMin: 500,
  budgetMax: 1500,
  categoryId: "web-development",
};

test("accepts a normal job payload", () => {
  const result = createJobSchema.safeParse(validPayload);
  assert.equal(result.success, true, JSON.stringify(result.error?.issues));
});

test("accepts a payload without skills and defaults to an empty array", () => {
  const result = createJobSchema.safeParse(validPayload);
  assert.equal(result.success, true);
  assert.deepEqual(result.data.skills, []);
});

test("rejects an oversized title", () => {
  const result = createJobSchema.safeParse({ ...validPayload, title: "x".repeat(10000) });
  assert.equal(result.success, false, "a 10 000 character title must not be accepted");
});

test("rejects an oversized description", () => {
  const result = createJobSchema.safeParse({ ...validPayload, description: "y".repeat(50000) });
  assert.equal(result.success, false, "a 50 000 character description must not be accepted");
});

test("rejects an oversized categoryId", () => {
  const result = createJobSchema.safeParse({ ...validPayload, categoryId: "c".repeat(500) });
  assert.equal(result.success, false, "a 500 character categoryId must not be accepted");
});

test("rejects an oversized skills array", () => {
  const skills = Array.from({ length: 200 }, () => "javascript");
  const result = createJobSchema.safeParse({ ...validPayload, skills });
  assert.equal(result.success, false, "a 200 entry skills array must not be accepted");
});

test("rejects an oversized single skill", () => {
  const result = createJobSchema.safeParse({ ...validPayload, skills: ["s".repeat(500)] });
  assert.equal(result.success, false, "a 500 character skill must not be accepted");
});
