import type { ErrorRequestHandler, RequestHandler } from "express";

/** An error with an HTTP status code, safe to show to the user. */
export class HttpError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/** Any request that matched no route. */
export const notFoundHandler: RequestHandler = (req) => {
  throw new HttpError(404, `Route not found: ${req.method} ${req.path}`);
};

/**
 * The one place that turns errors into responses, so every error has the
 * same shape: { "error": { "message": "..." } }.
 * Unexpected errors are logged on the server but never shown to the user.
 */
export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: { message: err.message } });
    return;
  }

  // express.json() throws this when the request body is not valid JSON.
  if (err?.type === "entity.parse.failed") {
    res.status(400).json({ error: { message: "Request body is not valid JSON" } });
    return;
  }

  console.error(err);
  res.status(500).json({ error: { message: "Something went wrong" } });
};
