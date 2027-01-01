import "server-only";
import { neon } from "@neondatabase/serverless";
import postgres from "postgres";

type QueryClient = (strings: TemplateStringsArray, ...values: unknown[]) => Promise<any[]>;

let client: QueryClient | undefined;

/**
 * Database adapter shared by existing route handlers.
 *
 * Default remains Neon for backwards compatibility. Set DB_DRIVER=postgres
 * and DATABASE_URL to a local PostgreSQL URL on the self-hosted server to
 * switch the application without changing every API route.
 */
export function getDb(): QueryClient {
  if (client) return client;

  const connectionString = process.env.DATABASE_URL?.trim();
  if (!connectionString) {
    throw new Error("DATABASE_URL is not configured on the server");
  }

  const driver = (process.env.DB_DRIVER || "neon").trim().toLowerCase();
  if (driver === "postgres") {
    client = postgres(connectionString, {
      max: Number(process.env.DB_POOL_MAX || 10),
      idle_timeout: 20,
      connect_timeout: 10,
      prepare: false,
      ssl: process.env.DB_SSL === "true" ? "require" : false,
    }) as unknown as QueryClient;
    return client;
  }

  if (driver !== "neon") {
    throw new Error("Unsupported DB_DRIVER. Use 'neon' or 'postgres'.");
  }

  client = neon(connectionString) as unknown as QueryClient;
  return client;
}
