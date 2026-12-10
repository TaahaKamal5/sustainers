import type { Room, Scene } from "@workspace/api-client-react";

export type RoomPortal = {
  axis: "x" | "z";
  side: -1 | 1;
  offset: number;
  width: number;
  height: number;
};

type Bounds = { x0: number; x1: number; z0: number; z1: number };

function bounds(room: Room): Bounds {
  const [x, , z] = room.position;
  const [width, , depth] = room.size;
  return { x0: x - width / 2, x1: x + width / 2, z0: z - depth / 2, z1: z + depth / 2 };
}

function resize(room: Room, { x0, x1, z0, z1 }: Bounds): Room {
  return {
    ...room,
    position: [(x0 + x1) / 2, room.position[1], (z0 + z1) / 2],
    size: [x1 - x0, room.size[1], z1 - z0],
  };
}

export const iaaRoomKey = (key: string) => key === "north-service-l1" ? "annex-east-l1" : key;

// Adapt the existing demo layout for the viewer without reseeding its rooms,
// hotspots or tours. Partition sizes are illustrative fractions of the plan.
export function iaaInteriorLayout(scene: Scene): Scene {
  if (scene.organizationSlug !== "iaa" || scene.modelUrl) return scene;
  const find = (key: string) => scene.rooms.find((room) => room.key === key);
  const annex = find("annex-east-l1");
  const annexNeighbor = find("north-service-l1");
  const merged = annex && annexNeighbor && (() => {
    const a = bounds(annex);
    const b = bounds(annexNeighbor);
    if (Math.abs(a.x1 - b.x0) > 0.25 || Math.abs(a.z0 - b.z0) > 0.25 || Math.abs(a.z1 - b.z1) > 0.25) return undefined;
    return resize({ ...annex, description: "A single prayer annex beside the main prayer hall." },
      { x0: a.x0, x1: b.x1, z0: a.z0, z1: a.z1 });
  })();

  const clinic = find("clinic-l1");
  const office = find("south-office-l1");
  const entrance = find("mens-entrance-l1");
  const canSplit = clinic && office && entrance && !find("arrival-hall-l1");
  const officeWing = canSplit && (() => {
    const c = bounds(clinic);
    const s = bounds(office);
    const e = bounds(entrance);
    const corridorX = Math.min(e.x1, s.x1, c.x1);
    const corridorStart = Math.max(e.x0, s.x0, c.x0, corridorX - (s.x1 - s.x0) * 0.36);
    if (corridorX - corridorStart < 0.8 || s.z0 >= c.z0 || Math.abs(s.z0 - e.z1) > 0.25) return undefined;
    const zSplit = c.z0 + (c.z1 - c.z0) * 0.27;
    const connector = resize({
      ...clinic, label: "Gym Connector Hallway", color: "#e2d6bc",
      description: "Connects the men’s entrance passage to the gym. Three offices open off this hallway.",
    }, { ...c, z1: zSplit });
    const arrival = resize({
      ...connector, id: -Math.abs(clinic.id) * 10 - 4, key: "arrival-hall-l1", label: "Entrance Passage",
      description: "The passage from the men’s entrance to the office corridor and gym.",
    }, { x0: corridorStart, x1: corridorX, z0: Math.max(s.z0, e.z1), z1: c.z0 });
    const offices = [1, 0.82, 0.64].map((depth, index) => resize({
      ...clinic, id: -Math.abs(clinic.id) * 10 - index - 1, key: `clinic-office-${index + 1}`,
      label: `Office ${index + 1}`,
      description: "Office off the gym connector. Its size and furnishings are illustrative.",
      color: office.color, isProvisional: true,
    }, {
      x0: c.x0 + (c.x1 - c.x0) * index / 3,
      x1: c.x0 + (c.x1 - c.x0) * (index + 1) / 3,
      z0: zSplit, z1: zSplit + (c.z1 - zSplit) * depth,
    }));
    const shortenedOffice = resize(office, { ...s, x1: corridorStart });
    // The entrance passage crosses the outer end of the old service hallway.
    const service = find("hallway-l1");
    const serviceBounds = service && bounds(service);
    const shortenedService = service && serviceBounds && corridorStart > serviceBounds.x0 && corridorStart < serviceBounds.x1
      ? resize(service, { ...serviceBounds, x1: corridorStart }) : undefined;
    return { connector, arrival, offices, shortenedOffice, shortenedService };
  })();

  const rooms = scene.rooms.flatMap((room) => {
    if (merged && room.key === "annex-east-l1") return [merged];
    if (merged && room.key === "north-service-l1") return [];
    if (officeWing && room.key === "clinic-l1") return [officeWing.connector, officeWing.arrival, ...officeWing.offices];
    if (officeWing && room.key === "south-office-l1") return [officeWing.shortenedOffice];
    if (officeWing && officeWing.shortenedService && room.key === "hallway-l1") return [officeWing.shortenedService];
    return [room];
  });
  return {
    ...scene, rooms,
    hotspots: merged ? scene.hotspots.map((hotspot) => hotspot.roomKey === "north-service-l1"
      ? { ...hotspot, roomKey: merged.key } : hotspot) : scene.hotspots,
    tour: merged ? scene.tour.map((stop) => stop.roomKey === "north-service-l1"
      ? { ...stop, roomKey: merged.key } : stop) : scene.tour,
  };
}

const openings = new Map<string, string[]>([
  ["gym", ["corridor-l1", "clinic-l1"]],
  ["corridor-l1", ["gym", "prayer-hall", "womens-lobby-l1"]],
  ["womens-lobby-l1", ["corridor-l1"]],
  ["mens-entrance-l1", ["arrival-hall-l1"]],
  ["clinic-l1", ["arrival-hall-l1"]],
]);

export function roomPortals(room: Room, scene: Scene): RoomPortal[] {
  if (scene.organizationSlug !== "iaa" || scene.modelUrl) return [];
  const a = bounds(room);
  return (openings.get(room.key) ?? []).flatMap((key) => {
    const neighbor = scene.rooms.find((candidate) => candidate.key === key && candidate.floorKey === room.floorKey);
    if (!neighbor || (key === "clinic-l1" && !scene.rooms.some(({ key }) => key === "arrival-hall-l1"))) return [];
    const b = bounds(neighbor);
    for (const axis of ["x", "z"] as const) {
      const across = axis === "x" ? "z" : "x";
      const low = Math.max(a[`${across}0`], b[`${across}0`]);
      const high = Math.min(a[`${across}1`], b[`${across}1`]);
      if (high - low < 1) continue;
      const side = Math.abs(a[`${axis}1`] - b[`${axis}0`]) < 0.22 ? 1
        : Math.abs(a[`${axis}0`] - b[`${axis}1`]) < 0.22 ? -1 : undefined;
      if (!side) continue;
      const center = (low + high) / 2;
      const offset = center - (a[`${across}0`] + a[`${across}1`]) / 2;
      return [{ axis, side, offset, width: Math.min(3.5, (high - low) * 0.76), height: Math.min(2.9, room.size[1] * 0.69) }];
    }
    return [];
  });
}
