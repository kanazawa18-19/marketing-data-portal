// サービス別の営業地図（ADD-034）
import { adoptionAt } from "./adoption";
import { statusAt } from "./facilityStatus";
import { PREFECTURE_TILES } from "./prefectures";
import type { Adoption, AdoptionState, Facility, FacilityEvent } from "./types";

export interface CoverageCount {
  total: number;
  adopted: number;
  unknown: number;
}

export interface CoveragePoint {
  facility: Facility;
  state: AdoptionState | null;
}

export function coverage(input: {
  facilities: Facility[];
  adoptions: Adoption[];
  facilityEvents: FacilityEvent[];
  serviceId: string;
  date: string;
}) {
  const byPrefecture = new Map<string, CoverageCount>();
  const points: CoveragePoint[] = [];
  let noPrefecture = 0;
  let noLocation = 0;
  const open: Facility[] = []; // 地図の件数と一覧で同じ施設を使う

  for (const facility of input.facilities) {
    if (statusAt(input.facilityEvents, facility.id, input.date).state === "閉館") continue;
    open.push(facility);
    const state = adoptionAt(input.adoptions, facility.id, input.serviceId, input.date);
    if (PREFECTURE_TILES[facility.prefecture]) {
      const c = byPrefecture.get(facility.prefecture) ?? { total: 0, adopted: 0, unknown: 0 };
      c.total += 1;
      if (state === "導入中") c.adopted += 1;
      if (state === null) c.unknown += 1;
      byPrefecture.set(facility.prefecture, c);
    } else noPrefecture += 1;
    if (facility.lat === null || facility.lng === null) noLocation += 1;
    else points.push({ facility, state });
  }
  return { open, byPrefecture, points, noPrefecture, noLocation };
}
