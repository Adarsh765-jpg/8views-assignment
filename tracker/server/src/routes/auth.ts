// Login, logout and "who am I".

import { Router } from "express";
import { z } from "zod";
import { clearLoginCookie, getUserId, requireAuth, setLoginCookie } from "../auth";
import * as auth from "../services/auth";
import { parseInput } from "../validation";

const loginSchema = z.object({
  email: z.string({ error: "Email is required" }).trim().min(1, "Email is required").max(200, "Email is too long"),
  password: z.string({ error: "Password is required" }).min(1, "Password is required").max(200, "Password is too long"),
});

export const authRouter = Router();

authRouter.post("/login", async (req, res) => {
  const { email, password } = parseInput(loginSchema, req.body);
  const user = await auth.checkLogin(email, password);
  setLoginCookie(res, user);
  res.json({ user });
});

// Logging out only clears the cookie. The token itself stays valid until it
// expires (8 hours); we keep no server-side list of revoked tokens.
authRouter.post("/logout", (_req, res) => {
  clearLoginCookie(res);
  res.status(204).end();
});

authRouter.get("/me", requireAuth, async (_req, res) => {
  res.json({ user: await auth.getUser(getUserId(res)) });
});
