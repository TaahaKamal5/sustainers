import type { Mission, Scene } from "@workspace/api-client-react";

export function orderedOperatingMissions(missions: Mission[]) {
  const ordered = missions
    .filter((mission) => mission.isActive && mission.kind === "operating")
    .slice()
    .sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
  const general = ordered.find((mission) => mission.slug === "general-operations");
  const landscaping = ordered.find((mission) => mission.slug === "parking-exterior");
  return [
    ...(general ? [general] : []),
    ...ordered.filter((mission) => mission.slug !== "general-operations" && mission.slug !== "parking-exterior"),
    ...(landscaping ? [landscaping] : []),
  ];
}

const TOUR_LOCATIONS: Record<string, {
  roomKey?: string;
  mode: "interior" | "exterior";
  cameraPosition: [number, number, number];
  cameraTarget: [number, number, number];
}> = {
  "general-operations": {
    mode: "exterior",
    cameraPosition: [0, 16, 78],
    cameraTarget: [0, 5, 0],
  },
  "water-for-wudu": {
    roomKey: "wudu",
    mode: "interior",
    cameraPosition: [-4, 14, 30],
    cameraTarget: [14, 2.5, 0],
  },
  "lighting-electricity": {
    roomKey: "gym",
    mode: "interior",
    cameraPosition: [15, 22, 32],
    cameraTarget: [-1, 2.5, 12],
  },
  "heating-cooling": {
    roomKey: "prayer-hall",
    mode: "interior",
    cameraPosition: [10, 22, -2],
    cameraTarget: [-1, 2.5, -24],
  },
  "cooling-main-hall": {
    roomKey: "hall-gallery",
    mode: "interior",
    cameraPosition: [8, 30, -1],
    cameraTarget: [-3, 7.25, -23],
  },
  "cleaning-facility-care": {
    roomKey: "lobby",
    mode: "interior",
    cameraPosition: [12, 15, 38],
    cameraTarget: [0, 2, 30],
  },
  "security-lobby": {
    roomKey: "womens-lobby-l1",
    mode: "interior",
    cameraPosition: [-24, 14, -25],
    cameraTarget: [-31, 2, -31],
  },
  "technology-office": {
    roomKey: "north-office-l1",
    mode: "interior",
    cameraPosition: [-28, 13, -18],
    cameraTarget: [-18, 2, -18],
  },
  "personal-office": {
    roomKey: "south-office-l1",
    mode: "interior",
    cameraPosition: [26, 13, 35],
    cameraTarget: [17, 2, 35],
  },
  "parking-exterior": {
    mode: "exterior",
    cameraPosition: [0, 18, 70],
    cameraTarget: [0, 1, 38],
  },
};

export function buildCampaignTour(scene: Scene, missions: Mission[]): Scene["tour"] {
  return orderedOperatingMissions(missions).map((mission, index) => {
    const location = TOUR_LOCATIONS[mission.slug];
    const roomKey = location
      ? location.roomKey ?? null
      : mission.roomKeys.find((key) => scene.rooms.some((room) => room.key === key)) ?? null;
    const room = roomKey ? scene.rooms.find((candidate) => candidate.key === roomKey) : undefined;
    const mode = location?.mode ?? (room ? "interior" : "exterior");
    const isLandscaping = mission.slug === "parking-exterior";
    return {
      id: mission.id,
      order: index + 1,
      title: mission.title,
      narration: mission.summary,
      cameraPosition: location?.cameraPosition ?? (isLandscaping ? [0, 18, 70] : [0, 16, 78]),
      cameraTarget: location?.cameraTarget ?? (isLandscaping ? [0, 1, 38] : [0, 5, 0]),
      mode,
      floorKey: room?.floorKey ?? null,
      roomKey,
      missionSlug: mission.slug,
    };
  });
}
