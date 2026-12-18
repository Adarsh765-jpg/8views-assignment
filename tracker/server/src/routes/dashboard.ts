import { Router } from "express";
import { getAgencyId } from "../auth";
import { config } from "../config";
import { getDashboard, todayIn } from "../services/dashboard";

export const dashboardRouter = Router();

dashboardRouter.get("/", async (_req, res) => {
  // "Today" is decided on the server in one configured time zone (APP_TIMEZONE),
  // so every user of the agency sees the same overdue list.
  const today = todayIn(config.timeZone);
  res.json(await getDashboard(getAgencyId(res), today, config.timeZone));
});
