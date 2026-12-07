import { Router, type IRouter } from "express";
import { eq, sql } from "drizzle-orm";
import { db, liveStatesTable, type LiveStateRow } from "@workspace/db";
import { UpdateLiveStateBody } from "@workspace/api-zod";
import { LIVE_ROLES, loadOrg, requireAuth, requireOrgRole } from "../lib/auth";

const router: IRouter = Router();

function serialize(slug: string, s: LiveStateRow) {
  return {
    organizationSlug: slug,
    mode: s.mode,
    missionSlug: s.missionSlug,
    headline: s.headline,
    message: s.message,
    showDonorFeed: s.showDonorFeed,
    showQrCode: s.showQrCode,
    tourStopIndex: s.tourStopIndex,
    version: s.version,
    updatedAt: s.updatedAt.toISOString(),
  };
}

async function getOrCreate(organizationId: number): Promise<LiveStateRow> {
  const [existing] = await db
    .select()
    .from(liveStatesTable)
    .where(eq(liveStatesTable.organizationId, organizationId))
    .limit(1);
  if (existing) return existing;
  const [created] = await db
    .insert(liveStatesTable)
    .values({ organizationId })
    .onConflictDoNothing()
    .returning();
  if (created) return created;
  const [row] = await db
    .select()
    .from(liveStatesTable)
    .where(eq(liveStatesTable.organizationId, organizationId));
  return row!;
}

router.get("/orgs/:orgSlug/live", async (req, res) => {
  const org = await loadOrg(req.params.orgSlug);
  if (!org) {
    res.status(404).json({ error: "Organization not found" });
    return;
  }
  res.setHeader("Cache-Control", "no-store");
  res.json(serialize(org.slug, await getOrCreate(org.id)));
});

router.put(
  "/orgs/:orgSlug/live",
  requireAuth,
  requireOrgRole(LIVE_ROLES),
  async (req, res) => {
    const parsed = UpdateLiveStateBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid live state" });
      return;
    }
    const org = req.org!;
    await getOrCreate(org.id);
    const [updated] = await db
      .update(liveStatesTable)
      .set({
        ...parsed.data,
        version: sql`${liveStatesTable.version} + 1`,
        updatedAt: new Date(),
      })
      .where(eq(liveStatesTable.organizationId, org.id))
      .returning();
    res.json(serialize(org.slug, updated!));
  },
);

export default router;
