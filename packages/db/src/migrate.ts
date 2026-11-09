import { fileURLToPath } from "node:url";
import { migrate } from "drizzle-orm/libsql/migrator";
import { client, db } from "./client";

const migrationsFolder = fileURLToPath(new URL("../migrations", import.meta.url));

await migrate(db, { migrationsFolder });
client.close();
