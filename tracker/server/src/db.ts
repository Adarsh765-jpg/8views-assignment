import pg from "pg";

// By default `pg` turns a DATE column into a JavaScript Date at local midnight,
// which can shift the day when converted to UTC. Keep DATE values as plain
// "YYYY-MM-DD" strings instead. (1082 is PostgreSQL's type id for DATE.)
pg.types.setTypeParser(1082, (value) => value);

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL is not set. Copy .env.example to .env in the repository root.");
}

// One shared pool of connections for the whole server.
export const pool = new pg.Pool({ connectionString });

// If the database drops an idle connection (restart, network blip), the pool
// emits 'error'. Without a listener Node would crash the whole server. The
// pool discards the broken connection itself; we only need to log it.
pool.on("error", (error) => {
  console.error("Idle database connection lost:", error.message);
});
