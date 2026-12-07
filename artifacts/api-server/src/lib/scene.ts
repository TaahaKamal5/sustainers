import { asc, eq } from "drizzle-orm";
import {
  db,
  floorsTable,
  hotspotsTable,
  missionsTable,
  roomsTable,
  tourStopsTable,
  type Organization,
} from "@workspace/db";

type RoomRow = typeof roomsTable.$inferSelect;
type HotspotRow = typeof hotspotsTable.$inferSelect;

export function serializeRoom(r: RoomRow, missionSlugs: Map<number, string>) {
  return {
    id: r.id,
    key: r.key,
    floorKey: r.floorKey,
    label: r.label,
    description: r.description,
    isProvisional: r.isProvisional,
    openToBelow: r.openToBelow,
    position: r.position,
    size: r.size,
    color: r.color,
    missionId: r.missionId,
    missionSlug: r.missionId != null ? (missionSlugs.get(r.missionId) ?? null) : null,
  };
}

export function serializeHotspot(h: HotspotRow, missionSlugs: Map<number, string>) {
  return {
    id: h.id,
    label: h.label,
    description: h.description,
    position: h.position,
    roomKey: h.roomKey,
    missionId: h.missionId,
    missionSlug: h.missionId != null ? (missionSlugs.get(h.missionId) ?? null) : null,
    sortOrder: h.sortOrder,
  };
}

export async function getMissionSlugMap(organizationId: number) {
  const rows = await db
    .select({ id: missionsTable.id, slug: missionsTable.slug })
    .from(missionsTable)
    .where(eq(missionsTable.organizationId, organizationId));
  return new Map(rows.map((r) => [r.id, r.slug]));
}

export async function buildScene(org: Organization) {
  const [floors, rooms, hotspots, tour, slugs] = await Promise.all([
    db
      .select()
      .from(floorsTable)
      .where(eq(floorsTable.organizationId, org.id))
      .orderBy(asc(floorsTable.level)),
    db
      .select()
      .from(roomsTable)
      .where(eq(roomsTable.organizationId, org.id))
      .orderBy(asc(roomsTable.sortOrder), asc(roomsTable.id)),
    db
      .select()
      .from(hotspotsTable)
      .where(eq(hotspotsTable.organizationId, org.id))
      .orderBy(asc(hotspotsTable.sortOrder), asc(hotspotsTable.id)),
    db
      .select()
      .from(tourStopsTable)
      .where(eq(tourStopsTable.organizationId, org.id))
      .orderBy(asc(tourStopsTable.order)),
    getMissionSlugMap(org.id),
  ]);
  return {
    organizationSlug: org.slug,
    name: org.sceneName || org.name,
    disclaimer: org.sceneDisclaimer,
    modelUrl: org.sceneModelUrl,
    footprint: { width: org.footprintWidth, depth: org.footprintDepth },
    floors: floors.map((f) => ({
      key: f.key,
      label: f.label,
      level: f.level,
      elevation: f.elevation,
      height: f.height,
    })),
    rooms: rooms.map((r) => serializeRoom(r, slugs)),
    hotspots: hotspots.map((h) => serializeHotspot(h, slugs)),
    tour: tour.map((t) => ({
      id: t.id,
      order: t.order,
      title: t.title,
      narration: t.narration,
      cameraPosition: t.cameraPosition,
      cameraTarget: t.cameraTarget,
      mode: t.mode,
      floorKey: t.floorKey,
      roomKey: t.roomKey,
      missionSlug: t.missionSlug,
    })),
  };
}
