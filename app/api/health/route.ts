import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const sql = getDb();
    const rows = await sql`SELECT current_database() AS database_name, now() AS checked_at`;
    return NextResponse.json({
      ok: true,
      service: "hawdy-smart-api",
      database: rows[0]?.database_name ?? null,
      checkedAt: rows[0]?.checked_at ?? null,
    });
  } catch (error) {
    console.error("Health check failed", error);
    return NextResponse.json(
      { ok: false, service: "hawdy-smart-api", error: "Database connection is not configured or unavailable" },
      { status: 503 },
    );
  }
}
