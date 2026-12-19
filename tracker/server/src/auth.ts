// Login tokens, the login check on every protected request, and CSRF protection.

import type { CookieOptions, Request, RequestHandler, Response } from "express";
import jwt from "jsonwebtoken";
import { config } from "./config";
import { HttpError } from "./errors";

export const TOKEN_COOKIE = "token";
const TOKEN_LIFETIME_SECONDS = 8 * 60 * 60; // 8 hours

// HttpOnly: page JavaScript cannot read the cookie, so an XSS bug cannot steal it.
// SameSite=Lax: the browser does not send it with requests started by other sites
// (except plain link clicks, which are GET and change nothing).
// Secure (production only): only sent over HTTPS.
const cookieOptions: CookieOptions = {
  httpOnly: true,
  sameSite: "lax",
  secure: config.isProduction,
  path: "/",
};

/** Signs a token saying "this user, of this agency" and stores it in the login cookie. */
export function setLoginCookie(res: Response, user: { id: number; agencyId: number }): void {
  const token = jwt.sign({ agencyId: user.agencyId }, config.jwtSecret, {
    subject: String(user.id),
    expiresIn: TOKEN_LIFETIME_SECONDS,
    algorithm: "HS256",
  });
  res.cookie(TOKEN_COOKIE, token, { ...cookieOptions, maxAge: TOKEN_LIFETIME_SECONDS * 1000 });
}

export function clearLoginCookie(res: Response): void {
  res.clearCookie(TOKEN_COOKIE, cookieOptions);
}

/**
 * Lets the request through only with a valid, unexpired token we signed.
 * The agency id comes from the verified token, never from the request body or URL,
 * so a user cannot act for another agency by changing what they send.
 */
export const requireAuth: RequestHandler = (req, res, next) => {
  const token = readCookie(req, TOKEN_COOKIE);
  if (!token) {
    throw new HttpError(401, "Please log in");
  }

  let payload: jwt.JwtPayload;
  try {
    // Only accept HS256: never let the token itself choose a weaker algorithm (such as "none").
    payload = jwt.verify(token, config.jwtSecret, { algorithms: ["HS256"] }) as jwt.JwtPayload;
  } catch {
    throw new HttpError(401, "Your session has expired. Please log in again.");
  }

  const userId = Number(payload.sub);
  if (!Number.isInteger(payload.agencyId) || !Number.isInteger(userId)) {
    throw new HttpError(401, "Your session has expired. Please log in again.");
  }

  res.locals.userId = userId;
  res.locals.agencyId = payload.agencyId;
  next();
};

/** The agency the logged-in user belongs to. Services use this for every query. */
export function getAgencyId(res: Response): number {
  return res.locals.agencyId as number;
}

export function getUserId(res: Response): number {
  return res.locals.userId as number;
}

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);
export const CSRF_HEADER = "x-requested-with";

/**
 * CSRF protection for requests that change data (POST, PATCH, ...).
 *
 * 1. They must carry the header `X-Requested-With`. A plain HTML form on another
 *    site cannot add custom headers, and a script on another site that tries is
 *    blocked by the browser, because this API allows no cross-site requests (no CORS).
 * 2. If the browser says where the request came from (Origin header), it must be
 *    our own frontend.
 *
 * Together with the SameSite cookie, a malicious site cannot make the user's
 * browser change data here.
 */
export const csrfProtection: RequestHandler = (req, _res, next) => {
  if (SAFE_METHODS.has(req.method)) {
    next();
    return;
  }
  if (!req.get(CSRF_HEADER)) {
    throw new HttpError(403, "Missing X-Requested-With header");
  }
  const origin = req.get("origin");
  if (origin && origin !== config.appOrigin) {
    throw new HttpError(403, "Request origin is not allowed");
  }
  next();
};

/** Reads one cookie from the Cookie header ("a=1; token=xyz"). */
function readCookie(req: Request, name: string): string | undefined {
  const header = req.get("cookie");
  if (!header) return undefined;

  for (const part of header.split(";")) {
    const [key, ...valueParts] = part.trim().split("=");
    if (key === name) {
      try {
        return decodeURIComponent(valueParts.join("="));
      } catch {
        return undefined; // broken %-encoding: treat it as no cookie (401), not a crash
      }
    }
  }
  return undefined;
}
