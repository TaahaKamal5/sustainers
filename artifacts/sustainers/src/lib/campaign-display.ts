import type { Mission, Scene } from "@workspace/api-client-react";

export type CampaignTourStop = Omit<Scene["tour"][number], "missionSlug"> & {
  missionSlug: string;
  missionSlugs: string[];
};

export function orderedOperatingMissions(missions: Mission[]) {
  const ordered = missions
    .filter((mission) => mission.isActive && mission.kind === "operating")
    .slice()
    .sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
  const general = ordered.find((mission) => mission.slug === "general-operations");
  const electricity = ordered.find((mission) => mission.slug === "lighting-electricity");
  const heating = ordered.find((mission) => mission.slug === "heating-cooling");
  const cooling = ordered.find((mission) => mission.slug === "cooling-main-hall");
  const landscaping = ordered.find((mission) => mission.slug === "parking-exterior");
  const prioritized = new Set(["general-operations", "lighting-electricity", "heating-cooling", "cooling-main-hall", "parking-exterior"]);
  return [
    ...(general ? [general] : []),
    ...(electricity ? [electricity] : []),
    ...(heating ? [heating] : []),
    ...(cooling ? [cooling] : []),
    ...ordered.filter((mission) => !prioritized.has(mission.slug)),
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
    cameraPosition: [15.2, 1.4, 1.6],
    cameraTarget: [14, 0.25, 0],
  },
  "lighting-electricity": {
    roomKey: "prayer-hall",
    mode: "interior",
    cameraPosition: [0, 14, 20],
    cameraTarget: [0, 7, -18],
  },
  "heating-cooling": {
    roomKey: "hall-gallery",
    mode: "interior",
    cameraPosition: [0, 15, 12],
    cameraTarget: [0, 17, 0],
  },
  "cooling-main-hall": {
    roomKey: "hall-gallery",
    mode: "interior",
    cameraPosition: [0, 15, 12],
    cameraTarget: [0, 17, 0],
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
  "parking-exterior": {
    mode: "exterior",
    cameraPosition: [0, 18, 70],
    cameraTarget: [0, 1, 38],
  },
};

export function buildCampaignTour(scene: Scene, missions: Mission[]): CampaignTourStop[] {
  const ordered = orderedOperatingMissions(missions);
  const stops: CampaignTourStop[] = [];
  const hasHeatingCampaign = ordered.some((candidate) => candidate.slug === "heating-cooling");
  for (const mission of ordered) {
    if (mission.slug === "cooling-main-hall" && hasHeatingCampaign) continue;
    const climateMissions = mission.slug === "heating-cooling"
      ? ["heating-cooling", "cooling-main-hall"]
          .map((slug) => ordered.find((candidate) => candidate.slug === slug))
          .filter((candidate) => candidate != null)
      : [mission];
    const location = TOUR_LOCATIONS[mission.slug];
    const roomKey = location
      ? location.roomKey ?? null
      : mission.roomKeys.find((key) => scene.rooms.some((room) => room.key === key)) ?? null;
    const room = roomKey ? scene.rooms.find((candidate) => candidate.key === roomKey) : undefined;
    const mode = location?.mode ?? (room ? "interior" : "exterior");
    const isLandscaping = mission.slug === "parking-exterior";
    const isClimateStop = climateMissions.length > 1;
    stops.push({
      id: mission.id,
      order: stops.length + 1,
      title: isClimateStop ? "Prayer Hall Open to Below · Heating & Cooling" : mission.title,
      narration: isClimateStop
        ? "The upper prayer hall opens above the main hall. Heating and cooling are presented together here because both systems keep this shared space comfortable through the seasons."
        : mission.summary,
      cameraPosition: location?.cameraPosition ?? (isLandscaping ? [0, 18, 70] : [0, 16, 78]),
      cameraTarget: location?.cameraTarget ?? (isLandscaping ? [0, 1, 38] : [0, 5, 0]),
      mode,
      floorKey: room?.floorKey ?? null,
      roomKey,
      missionSlug: mission.slug,
      missionSlugs: climateMissions.map((candidate) => candidate.slug),
    });
  }
  return stops;
}
