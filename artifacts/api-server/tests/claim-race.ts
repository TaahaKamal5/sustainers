// Regression check: concurrent first-owner claims must produce exactly one owner.
// Run from artifacts/api-server: ../../scripts/node_modules/.bin/tsx tests/claim-race.ts
import { eq } from "drizzle-orm";
import { db, membershipsTable, organizationsTable, pool } from "@workspace/db";
import { claimOrganizationOwnership } from "../src/lib/auth";

const [org] = await db
  .insert(organizationsTable)
  .values({ slug: `race-test-${Date.now()}`, name: "Race Test", shortName: "RT", city: "x", state: "x", isActive: false })
  .returning();
try {
  const results = await Promise.all(
    Array.from({ length: 8 }, (_, i) => claimOrganizationOwnership(org!.id, `user${i}@example.org`, `user_${i}`)),
  );
  const winners = results.filter((r) => r !== null).length;
  const owners = await db.select().from(membershipsTable).where(eq(membershipsTable.organizationId, org!.id));
  if (winners !== 1 || owners.length !== 1) throw new Error(`Expected 1 owner, got winners=${winners} rows=${owners.length}`);
  console.log("PASS: 8 concurrent claims -> exactly 1 owner");
} finally {
  await db.delete(organizationsTable).where(eq(organizationsTable.id, org!.id));
  await pool.end();
}
