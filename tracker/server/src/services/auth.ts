// Checking an email and password, and looking up the logged-in user.

import bcrypt from "bcryptjs";
import { pool } from "../db";
import { HttpError } from "../errors";

export interface User {
  id: number;
  email: string;
  agencyId: number;
  agencyName: string;
}

const USER_COLUMNS = `
  users.id, users.email,
  users.agency_id AS "agencyId",
  agencies.name AS "agencyName"`;

// A real bcrypt hash of a random password. When the email does not exist we still
// run one bcrypt comparison against it, so a wrong email takes as long as a wrong
// password: response time does not reveal which emails have accounts.
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password-just-for-timing", 10);

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

/**
 * Returns the user if the email and password match, otherwise throws 401 with
 * the same message for "no such email" and "wrong password", so the error does
 * not reveal which emails have accounts.
 */
export async function checkLogin(email: string, password: string): Promise<User> {
  const result = await pool.query<User & { passwordHash: string }>(
    `SELECT ${USER_COLUMNS}, users.password_hash AS "passwordHash"
       FROM users
       JOIN agencies ON agencies.id = users.agency_id
      WHERE users.email = lower($1)`,
    [email],
  );
  const found = result.rows[0];

  const passwordMatches = await bcrypt.compare(password, found?.passwordHash ?? DUMMY_HASH);
  if (!found || !passwordMatches) {
    throw new HttpError(401, "Email or password is incorrect");
  }

  return { id: found.id, email: found.email, agencyId: found.agencyId, agencyName: found.agencyName };
}

export async function getUser(userId: number): Promise<User> {
  const result = await pool.query<User>(
    `SELECT ${USER_COLUMNS} FROM users JOIN agencies ON agencies.id = users.agency_id WHERE users.id = $1`,
    [userId],
  );
  if (result.rows.length === 0) {
    throw new HttpError(401, "Please log in");
  }
  return result.rows[0];
}
