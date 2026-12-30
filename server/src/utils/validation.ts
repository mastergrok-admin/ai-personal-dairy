import { z } from "zod";

/** Any string `Date` can parse, so malformed dates fail validation rather than the query. */
export const dateString = z
  .string()
  .refine((value) => !Number.isNaN(Date.parse(value)), { message: "Invalid date" });
