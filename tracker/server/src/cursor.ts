// The pagination cursor sent to the browser: the last client's { name, id },
// as JSON, base64url-encoded. The browser treats it as an opaque token and
// just sends it back to get the next page.

import { z } from "zod";
import type { ClientCursor } from "./services/clients";

const cursorSchema = z.object({
  name: z.string(),
  id: z.number().int().positive(),
});

export function encodeCursor(cursor: ClientCursor): string {
  return Buffer.from(JSON.stringify(cursor)).toString("base64url");
}

/** Returns the decoded cursor, or null if the text is not a cursor we created. */
export function decodeCursor(text: string): ClientCursor | null {
  try {
    const json = JSON.parse(Buffer.from(text, "base64url").toString("utf8"));
    const result = cursorSchema.safeParse(json);
    return result.success ? result.data : null;
  } catch {
    return null; // not valid base64 / JSON
  }
}
