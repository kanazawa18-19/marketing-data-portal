// サービス別の浸透率（ADD-003）。分母は「施設台帳にある施設」で、市場全体ではない
import { adoptionAt } from "./adoption";
import { statusAt } from "./facilityStatus";
import { orgNamesAt } from "./relations";
import type { Adoption, Facility, FacilityEvent, Organization, Relation } from "./types";

export type GroupBy = "チェーン" | "地域" | "規模";

export interface Penetration {
  group: string;
  total: number; // 分母（閉館を除く）
  adopted: number;
  unknown: number; // 導入状況が分からない施設
  rateOfKnown: number | null; // 状況が分かる施設の中の割合
  rateFloor: number | null; // 分母全体に対する割合（少なくともこれだけ）
}

export function scaleLabel(rooms: number | null): string {
  if (rooms === null) return "客室数不明";
  if (rooms < 30) return "〜29室";
  if (rooms < 100) return "30〜99室";
  if (rooms < 300) return "100〜299室";
  return "300室〜";
}

export function penetration(input: {
  facilities: Facility[];
  adoptions: Adoption[];
  relations: Relation[];
  organizations: Organization[];
  facilityEvents: FacilityEvent[];
  serviceId: string;
  groupBy: GroupBy;
  date: string;
}): Penetration[] {
  const { serviceId, groupBy, date } = input;
  const groups = new Map<string, { total: number; adopted: number; unknown: number }>();

  for (const f of input.facilities) {
    if (statusAt(input.facilityEvents, f.id, date).state === "閉館") continue;
    let keys: string[];
    if (groupBy === "地域") keys = [f.prefecture || "都道府県不明"];
    else if (groupBy === "規模") keys = [scaleLabel(f.rooms)];
    else {
      const chains = orgNamesAt(input.relations, input.organizations, f.id, "チェーン", date);
      keys = chains.length ? chains : ["チェーン未登録"];
    }
    const state = adoptionAt(input.adoptions, f.id, serviceId, date);
    for (const key of keys) {
      const g = groups.get(key) ?? { total: 0, adopted: 0, unknown: 0 };
      g.total += 1;
      if (state === "導入中") g.adopted += 1;
      if (state === null) g.unknown += 1;
      groups.set(key, g);
    }
  }

  return Array.from(groups, ([group, g]) => {
    const known = g.total - g.unknown;
    return {
      group,
      ...g,
      rateOfKnown: known ? g.adopted / known : null,
      // 1件も状況が分からないときは 0% と言わない
      rateFloor: known ? g.adopted / g.total : null,
    };
  }).sort((a, b) => b.total - a.total || a.group.localeCompare(b.group, "ja"));
}
