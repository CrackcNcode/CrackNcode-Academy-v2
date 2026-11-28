import { PGlite } from "@electric-sql/pglite";
import { citext } from "@electric-sql/pglite/contrib/citext";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { createServer, LogLevel } from "pglite-server";
import path from "node:path";
import pg from "pg";

const DATA_DIR = path.resolve(process.env.PG_DATA_DIR || "./.local-db");
const PORT = Number(process.env.PG_PORT || 5492);

async function start() {
  console.log(`Starting PGlite with data directory: ${DATA_DIR}...`);
  const db = await PGlite.create({
    dataDir: DATA_DIR,
    extensions: {
      citext,
      pg_trgm,
    },
  });

  const server = createServer(db, {
    logLevel: LogLevel.Error,
  });

  server.listen(PORT, "127.0.0.1", async () => {
    console.log(`[PGlite] PostgreSQL server listening on 127.0.0.1:${PORT}`);

    // Quick verification query
    try {
      const client = new pg.Client({
        connectionString: `postgres://lms:lms@127.0.0.1:${PORT}/lms`,
      });
      await client.connect();
      const res = await client.query("SELECT 1 AS ok;");
      console.log("[PGlite] Verification client connected successfully:", res.rows[0]);
      await client.end();
    } catch (err) {
      console.error("[PGlite] Verification client error:", err);
    }
  });

  const stop = async () => {
    console.log("Shutting down PGlite server...");
    server.close();
    await db.close();
    process.exit(0);
  };

  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
}

start().catch((err) => {
  console.error("Failed to start local database:", err);
  process.exit(1);
});
