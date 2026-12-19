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

  // Other client errors raised by Express or its body parser, e.g. a body over
  // 100 KB (413), an unsupported encoding (415) or a URL with broken
  // %-encoding (400). Keep their status instead of turning them into a 500.
  const status = typeof err?.status === "number" ? err.status : 500;
  if (status >= 400 && status < 500) {
    const message = status === 413 ? "Request body is too large" : "The request could not be read";
    res.status(status).json({ error: { message } });
    return;
  }

  console.error(err);
  res.status(500).json({ error: { message: "Something went wrong" } });
};
