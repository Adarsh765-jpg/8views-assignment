import type { RequestHandler, Response } from "express";

/**
 * TEMPORARY (until login is added in Phase 7): every request acts as the demo
 * agency with id 1. Phase 7 replaces this with middleware that reads the
 * agency from the logged-in user's verified token.
 */
export const useDemoAgency: RequestHandler = (_req, res, next) => {
  res.locals.agencyId = 1;
  next();
};

/** The agency the current request acts for. Services use this for every query. */
export function getAgencyId(res: Response): number {
  return res.locals.agencyId as number;
}
