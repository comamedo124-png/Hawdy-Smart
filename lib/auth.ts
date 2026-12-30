import "server-only";
import { cookies } from "next/headers";
import { createHash } from "node:crypto";
import { getDb } from "@/lib/db";

export type FarmAccess = { userId: string; farmId: string; role: string };

export async function requireFarmAccess(farmId: string, allowedRoles?: string[]) {
  const cookieStore = await cookies();
  const token = cookieStore.get("hawdy_session")?.value;
  if (!token) return null;
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const sql = getDb();
  const rows = (await sql`
    SELECT s.user_id, m.farm_id, m.role
    FROM app_sessions s
    JOIN app_users u ON u.id = s.user_id AND u.status = 'active'
    JOIN farm_memberships m ON m.user_id = u.id
    WHERE s.token_hash = ${tokenHash}
      AND s.expires_at > now()
      AND m.farm_id = ${farmId}
    LIMIT 1
  `) as unknown as Array<{ user_id: string; farm_id: string; role: string }>;
  const row = rows[0] as { user_id: string; farm_id: string; role: string } | undefined;
  if (!row || (allowedRoles && !allowedRoles.includes(row.role))) return null;
  return { userId: row.user_id, farmId: row.farm_id, role: row.role } satisfies FarmAccess;
}
