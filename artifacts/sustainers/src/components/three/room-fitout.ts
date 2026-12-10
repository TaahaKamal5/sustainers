import type { Room } from "@workspace/api-client-react";

type HallFitout = {
  kind: "men" | "women" | "upper";
  rotation: number;
  glazedEntry?: boolean;
  foyer?: boolean;
  officeHall?: boolean;
  enclosedEnd?: boolean;
  frameFoyerConnection?: boolean;
};

const hallFitouts: Partial<Record<string, HallFitout>> = {
  "mens-entrance-l1": { kind: "men", rotation: Math.PI / 2, glazedEntry: true },
  lobby: { kind: "men", rotation: Math.PI / 2, foyer: true },
  "corridor-l1": { kind: "men", rotation: Math.PI / 2, frameFoyerConnection: true },
  "womens-entrance-l1": { kind: "women", rotation: -Math.PI / 2, glazedEntry: true },
  "womens-lobby-l1": { kind: "women", rotation: -Math.PI / 2, foyer: true, frameFoyerConnection: true },
  "corridor-l2": { kind: "upper", rotation: Math.PI / 2, foyer: true },
  "side-rooms-l2": { kind: "upper", rotation: 0 },
  "lobby-l2": { kind: "upper", rotation: Math.PI / 2, enclosedEnd: true },
  "hallway-l1": { kind: "men", rotation: Math.PI / 2 },
  "clinic-l1": { kind: "men", rotation: Math.PI / 2, officeHall: true },
  "arrival-hall-l1": { kind: "men", rotation: 0 },
};

const connectedHalls = new Map<string, string[]>([
  ["mens-entrance-l1", ["lobby", "corridor-l1", "arrival-hall-l1", "clinic-l1"]],
  ["lobby", ["corridor-l1", "womens-lobby-l1", "womens-entrance-l1"]],
  ["arrival-hall-l1", ["mens-entrance-l1", "clinic-l1", "gym"]],
  ["clinic-l1", ["arrival-hall-l1", "gym"]],
  ["gym", ["clinic-l1", "corridor-l1", "prayer-hall"]],
  ["gym-gallery", ["clinic-l1", "corridor-l1", "prayer-hall"]],
  ["corridor-l1", ["gym", "prayer-hall", "lobby", "womens-lobby-l1", "womens-entrance-l1"]],
  ["womens-entrance-l1", ["womens-lobby-l1"]],
  ["womens-lobby-l1", ["womens-entrance-l1", "corridor-l1"]],
  ["corridor-l2", ["lobby-l2"]],
  ["side-rooms-l2", ["lobby-l2"]],
]);

export function connectedHallKeys(key: string | null) {
  return key ? connectedHalls.get(key) : undefined;
}

export function roomFitout(key: string) {
  const hall = Object.hasOwn(hallFitouts, key) ? hallFitouts[key] : undefined;
  if (hall) return hall;
  if (key === "upper-classrooms" || key.startsWith("classroom-")) return { kind: "classroom" } as const;
  if (key === "north-office-l1" || key === "south-office-l1" || key.startsWith("clinic-office-")) return { kind: "office" } as const;
  if (["north-service-l1", "service-south-l1", "facilities-l2", "unlabeled-room-l2", "north-room-l2", "east-room-l2"].includes(key)) {
    return { kind: "support" } as const;
  }
  if (key === "sisters-prayer-l2" || key === "sisters-prayer-west-l2") return { kind: "sisters-prayer" } as const;
  return undefined;
}

export type RoomFitout = NonNullable<ReturnType<typeof roomFitout>>;

export function prayerHallView(room: Room) {
  const [x, y, z] = room.position;
  const [w, h, d] = room.size;
  const floor = y - h / 2;
  const eyeX = x + w * 0.13;
  const eyeY = floor + h * 0.86;
  return {
    position: [eyeX, eyeY, z + d * 0.43] as [number, number, number],
    target: [x, floor + h * 0.64, z - d * 0.43] as [number, number, number],
    fov: 49,
    approach: {
      rear: [eyeX, eyeY, z + d * 0.72] as [number, number, number],
      clearance: floor + h * 2.8,
    },
  };
}

export function prayerHallCeilingView(room: Room) {
  const [x, y, z] = room.position;
  const [w, h, d] = room.size;
  return {
    position: [x + w * 0.14, y + h * 0.12, z + d * 0.36] as [number, number, number],
    target: [x, y + h * 1.26, z] as [number, number, number],
    fov: 54,
    lift: 0,
  };
}

export function furnishedRoomView(room: Room) {
  const fitout = roomFitout(room.key);
  if (!fitout || room.openToBelow) return undefined;
  const [x, y, z] = room.position;
  const [w, h, d] = room.size;
  const eyeY = y - h / 2 + Math.min(1.65, h * 0.48);
  const rotation = "rotation" in fitout ? fitout.rotation : 0;
  const [width, length] = rotation ? [d, w] : [w, d];
  const world = (dx: number, dy: number, dz: number): [number, number, number] => [
    x + dx * Math.cos(rotation) + dz * Math.sin(rotation),
    dy,
    z - dx * Math.sin(rotation) + dz * Math.cos(rotation),
  ];
  if (room.key === "sisters-prayer-l2") {
    return {
      position: world(-width * 0.30, eyeY, -length * 0.28),
      target: world(width * 0.13, eyeY - h * 0.96, -length * 1.2),
    };
  }
  if (room.key === "womens-lobby-l1") {
    return { position: world(width * 0.12, eyeY, -length * 0.38), target: world(0, eyeY - 0.2, length * 0.60) };
  }
  if (room.key === "corridor-l2" || room.key === "arrival-hall-l1") {
    return { position: world(width * 0.18, eyeY, -length * 0.37), target: world(0, eyeY - 0.2, length * 0.41) };
  }
  return {
    position: world(-width * 0.22, eyeY, length * 0.37),
    target: world(width * 0.1, eyeY - h * 0.07, -length * 0.38),
  };
}
