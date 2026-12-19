import { z } from "zod";
import { HttpError } from "./errors";

/**
 * Checks `data` against a Zod schema. Returns the cleaned value (e.g. trimmed
 * strings) or throws a 400 HttpError listing every problem, such as:
 *   "name: Name cannot be empty; dueDate: Due date must be a real date in YYYY-MM-DD format"
 */
export function parseInput<T>(schema: z.ZodType<T>, data: unknown): T {
  // PostgreSQL text cannot store the NUL character (\u0000); sending one would
  // make the query fail with a 500. Reject it here with a clear 400 instead.
  if (containsNulCharacter(data)) {
    throw new HttpError(400, "Text cannot contain the NUL character (\\u0000)");
  }

  const result = schema.safeParse(data);
  if (result.success) {
    return result.data;
  }

  const message = result.error.issues
    .map((issue) => (issue.path.length > 0 ? `${issue.path.join(".")}: ${issue.message}` : issue.message))
    .join("; ");
  throw new HttpError(400, message);
}

// PostgreSQL's `integer` type stops at 2,147,483,647. A bigger id could never
// exist, and passing one to the database would cause an error, so reject it here.
export const MAX_ID = 2_147_483_647;

/** True if any string inside the value (also nested in objects and arrays) contains \u0000. */
function containsNulCharacter(value: unknown): boolean {
  if (typeof value === "string") return value.includes("\u0000");
  if (Array.isArray(value)) return value.some(containsNulCharacter);
  if (value !== null && typeof value === "object") return Object.values(value).some(containsNulCharacter);
  return false;
}

/** A route parameter like `/clients/:id`, given as text, that must be a positive whole number. */
export const idParamSchema = z.object({
  id: z.coerce
    .number({ error: "Id must be a number" })
    .int("Id must be a whole number")
    .positive("Id must be positive")
    .max(MAX_ID, "Id is too large"),
});

/** An id sent in a JSON body. Must already be a number: "5" or true are rejected. */
export function idSchema(message: string) {
  return z.number({ error: message }).int(message).positive(message).max(MAX_ID, message);
}

/** An id taken from the URL, where it arrives as text ("/tasks/5"). */
export function idParamSchemaWith(message: string) {
  return z.coerce.number({ error: message }).int(message).positive(message).max(MAX_ID, message);
}
