// All settings read from environment variables, checked once at startup so a
// missing or wrong setting fails immediately with a clear message.

function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} is not set. Copy .env.example to .env in the repository root.`);
  }
  return value;
}

const jwtSecret = required("JWT_SECRET");
if (jwtSecret.length < 32) {
  throw new Error("JWT_SECRET must be at least 32 characters long.");
}

const timeZone = process.env.APP_TIMEZONE ?? "UTC";
try {
  new Intl.DateTimeFormat("en-US", { timeZone }); // throws for an unknown zone
} catch {
  throw new Error(`APP_TIMEZONE "${timeZone}" is not a valid time zone name, e.g. "UTC" or "Asia/Kolkata".`);
}

export const config = {
  jwtSecret,
  // The address the frontend is served from. Requests that change data must come from here.
  appOrigin: process.env.APP_ORIGIN ?? "http://localhost:5173",
  // In production the cookie is only sent over HTTPS. Local development uses plain HTTP.
  isProduction: process.env.NODE_ENV === "production",
  // The time zone that decides what "today" is for overdue tasks.
  timeZone,
};
