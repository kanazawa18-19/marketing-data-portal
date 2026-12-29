// 施設の検索（ADD-166）
import { adoptionAt } from "./adoption";
import { statusAt, type OperatingState } from "./facilityStatus";
import { relationsAt } from "./relations";
import type { AdoptionState, PortalData, Facility } from "./types";

export interface SearchQuery {
  keyword: string; // 空白区切りは全部を含むもの
  prefecture: string;
  type: string;
  minRooms: number | null;
  maxRooms: number | null;
  serviceId: string;
  adoption: AdoptionState | "不明" | "";
  operating: OperatingState | "";
}

export const EMPTY_QUERY: SearchQuery = {
  keyword: "", prefecture: "", type: "", minRooms: null, maxRooms: null, serviceId: "", adoption: "", operating: "",
};

const normalize = (s: string) => s.normalize("NFKC").toLowerCase();

/** 施設の選択欄の絞り込み。空白区切りは全部を含むもの */
export function filterFacilities(facilities: Facility[], keyword: string): Facility[] {
  const words = normalize(keyword).split(/\s+/).filter(Boolean);
  return facilities.filter((f) => words.every((w) => normalize(`${f.id} ${f.name}`).includes(w)));
}

export function searchFacilities(data: PortalData, q: SearchQuery, date: string) {
  const orgNames = new Map(data.organizations.map((o) => [o.id, o.name]));
  const words = normalize(q.keyword).split(/\s+/).filter(Boolean);
  const byRooms = q.minRooms !== null || q.maxRooms !== null;
  let unknownRooms = 0;

  const results: Facility[] = data.facilities.filter((f) => {
    if (q.prefecture && f.prefecture !== q.prefecture) return false;
    if (q.type && f.type !== q.type) return false;
    if (q.operating && statusAt(data.facilityEvents, f.id, date).state !== q.operating) return false;
    if (q.serviceId && q.adoption) {
      if ((adoptionAt(data.adoptions, f.id, q.serviceId, date) ?? "不明") !== q.adoption) return false;
    }
    if (words.length) {
      const related = relationsAt(data.relations, f.id, date).map((r) => orgNames.get(r.orgId) ?? "");
      const haystack = normalize([f.id, f.name, f.prefecture, f.city, ...related].join(" "));
      if (!words.every((w) => haystack.includes(w))) return false;
    }
    if (byRooms) {
      // 客室数の条件は最後に見て、ほかの条件には合うのに外れた件数を伝える
      if (f.rooms === null) { unknownRooms += 1; return false; }
      if (q.minRooms !== null && f.rooms < q.minRooms) return false;
      if (q.maxRooms !== null && f.rooms > q.maxRooms) return false;
    }
    return true;
  });
  return { results, unknownRooms };
}
