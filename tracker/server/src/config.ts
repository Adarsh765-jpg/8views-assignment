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

const appOrigin = process.env.APP_ORIGIN ?? "http://localhost:5173";
// The CSRF check compares this with the browser's Origin header exactly, so it
// must be just scheme + host (+ port): "https://app.example.com", not ".../" or a path.
let parsedOrigin: string | undefined;
try {
  parsedOrigin = new URL(appOrigin).origin;
} catch {
  // handled below
}
if (parsedOrigin !== appOrigin) {
  throw new Error(`APP_ORIGIN "${appOrigin}" must look like "https://app.example.com" (no path or trailing slash).`);
}

export const config = {
  jwtSecret,
  // The address the frontend is served from. Requests that change data must come from here.
  appOrigin,
  // In production the cookie is only sent over HTTPS. Local development uses plain HTTP.
  isProduction: process.env.NODE_ENV === "production",
  // The time zone that decides what "today" is for overdue tasks.
  timeZone,
};
