import type { Mission } from "@workspace/api-client-react";
import exterior from "@assets/front2_1796707177939.png";
import wudu from "@assets/image_1796666981476.png";
import gym from "@assets/image_1796709602898.png";
import prayerHall from "@assets/image_1796709965947.png";
import aerialExterior from "@assets/image_1796708082455.png";
import { assetUrl } from "@/lib/format";

const missionPhotos: Record<string, string> = {
  "general-operations": exterior,
  "water-for-wudu": wudu,
  "lighting-electricity": gym,
  "heating-cooling": prayerHall,
  "cooling-main-hall": gym,
  "cleaning-facility-care": wudu,
  "security-lobby": exterior,
  "parking-exterior": aerialExterior,
  "technology-office": prayerHall,
  "personal-office": exterior,
};

export function missionImage(mission: Pick<Mission, "slug" | "imageUrl">): string {
  return assetUrl(mission.imageUrl) ?? missionPhotos[mission.slug] ?? exterior;
}
