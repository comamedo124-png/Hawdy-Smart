import "server-only";
import { neon } from "@neondatabase/serverless";

let client: ReturnType<typeof neon> | undefined;

export function getDb(): any {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is not configured on the server");
  }
  client ??= neon(connectionString);
  return client;
}
