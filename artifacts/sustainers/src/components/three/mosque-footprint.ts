import type { Scene } from "@workspace/api-client-react";
import { furnishedRoomView, prayerHallCeilingView, prayerHallView } from "./room-fitout";

export type FootprintPoint = [number, number];

// Illustrative proportions traced from the aerial and registered to the plan
// extents. These are fractions of the existing scene footprint, not measurements.
export const roofSections: { key: string; height: number; outline: FootprintPoint[] }[] = [
  {
    key: "west-gym",
    height: 1,
    outline: [[-0.5, -0.24], [-0.1, -0.24], [-0.1, -0.2], [-0.1, 0.17], [-0.5, 0.17]],
  },
  {
    key: "angled-southwest",
    height: 0.98,
    outline: [[-0.5, 0.17], [-0.1, 0.17], [-0.1, 0.5], [-0.45, 0.5], [-0.5, 0.33]],
  },
  {
    key: "south-front",
    height: 1.02,
    outline: [[-0.1, -0.2], [0.26, -0.2], [0.26, 0.17], [0.5, 0.17], [0.5, 0.5], [-0.1, 0.5], [-0.1, 0.17]],
  },
  {
    key: "east-prayer-hall",
    height: 1.04,
    outline: [[0.26, -0.2], [0.5, -0.2], [0.5, -0.09], [0.535, -0.06], [0.55, -0.02],
      [0.55, 0.035], [0.535, 0.075], [0.5, 0.105], [0.5, 0.17], [0.26, 0.17]],
  },
  {
    key: "north-entry",
    height: 1.02,
    outline: [[-0.1, -0.28], [0.05, -0.28], [0.05, -0.5], [0.34, -0.5], [0.34, -0.36], [0.43, -0.36], [0.5, -0.28],
      [0.5, -0.2], [0.26, -0.2], [-0.1, -0.2], [-0.1, -0.24], [-0.5, -0.24]],
  },
];

export function entranceAnchors(width: number, depth: number, customModel = false) {
  // The unscaled plans put the two entry room centers near these fractions after
  // the existing quarter-turn from plan space to world space.
  return {
    south: [(customModel ? 0 : 0.188) * width, depth / 2] as FootprintPoint,
    north: [(customModel ? 0.16 : 0.164) * width, -depth / 2] as FootprintPoint,
  };
}

export function entranceView(scene: Scene, entrance: "north" | "south") {
  const width = scene.footprint?.width || 56;
  const depth = scene.footprint?.depth || 48;
  const [x, z] = entranceAnchors(width, depth, Boolean(scene.modelUrl))[entrance];
  const north = entrance === "north";
  const position: [number, number, number] = north
    ? [x + width * 0.24, 11, z - depth * 0.64]
    : [x, 14, z + depth * 0.45];
  const target: [number, number, number] = north ? [x + width * 0.06, 5, z] : [x, 4, z];
  return { position, target };
}

export function tourView(scene: Scene, stop: Scene["tour"][number]) {
  if (stop.mode === "exterior") {
    if (stop.roomKey === "womens-entrance-l1") return entranceView(scene, "north");
    if (stop.roomKey === "lobby" || stop.roomKey === "mens-entrance-l1") return entranceView(scene, "south");
  }
  if (stop.mode === "interior" && stop.roomKey) {
    const room = scene.rooms.find(({ key }) => key === stop.roomKey);
    if (room?.key === "prayer-hall") return prayerHallView(room);
    if (room?.key === "hall-gallery") {
      const mainHall = scene.rooms.find(({ key }) => key === "prayer-hall");
      if (mainHall) return prayerHallCeilingView(mainHall);
    }
    const view = room && furnishedRoomView(room);
    if (view) return view;
  }
  return {
    position: stop.cameraPosition as [number, number, number],
    target: stop.cameraTarget as [number, number, number],
  };
}
