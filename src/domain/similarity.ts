// 似た施設（ADD-005）と、導入事例に似た施設（ADD-032）。どの条件が似ているかを必ず返す
import { adoptionAt } from "./adoption";
import { statusAt } from "./facilityStatus";
import type { Adoption, CaseStudy, Facility, FacilityEvent } from "./types";

export const ROOMS_TOLERANCE = 0.3;

export interface Similarity {
  same: string[];
  different: string[];
  unknown: string[];
}

export function compareFacilities(base: Facility, other: Facility): Similarity {
  const r: Similarity = { same: [], different: [], unknown: [] };
  const attr = (label: string, a: string, b: string) => {
    if (!a || !b) r.unknown.push(label);
    else if (a === b) r.same.push(`${label}が同じ（${b}）`);
    else r.different.push(`${label}が違う（${a} / ${b}）`);
  };
  attr("都道府県", base.prefecture, other.prefecture);
  attr("施設タイプ", base.type, other.type);
  attr("価格帯", base.priceRange, other.priceRange);
  attr("温泉", base.onsen, other.onsen);
  if (base.rooms === null || other.rooms === null) r.unknown.push("客室数");
  else if (Math.abs(other.rooms - base.rooms) <= base.rooms * ROOMS_TOLERANCE) {
    r.same.push(`客室数が近い（${base.rooms}室 / ${other.rooms}室）`);
  } else r.different.push(`客室数が違う（${base.rooms}室 / ${other.rooms}室）`);
  return r;
}

export interface SimilarFacility {
  facility: Facility;
  similarity: Similarity;
}

const bySimilarity = (a: SimilarFacility, b: SimilarFacility) =>
  b.similarity.same.length - a.similarity.same.length ||
  a.similarity.different.length - b.similarity.different.length;

export function similarFacilities(base: Facility, facilities: Facility[], minSame = 2): SimilarFacility[] {
  return facilities
    .filter((f) => f.id !== base.id)
    .map((facility) => ({ facility, similarity: compareFacilities(base, facility) }))
    .filter((x) => x.similarity.same.length >= minSame)
    .sort(bySimilarity);
}

export interface CaseMatch extends SimilarFacility {
  caseStudy: CaseStudy;
}

export function facilitiesLikeCases(input: {
  cases: CaseStudy[];
  facilities: Facility[];
  adoptions: Adoption[];
  facilityEvents: FacilityEvent[];
  serviceId: string;
  date: string;
  minSame?: number;
}): CaseMatch[] {
  const { serviceId, date, minSame = 2 } = input;
  const bases = input.cases
    .filter((c) => c.serviceId === serviceId)
    .flatMap((caseStudy) => {
      const base = input.facilities.find((f) => f.id === caseStudy.facilityId);
      return base ? [{ caseStudy, base }] : [];
    });
  const excluded = new Set(bases.map((b) => b.base.id));

  return input.facilities
    .filter(
      (f) =>
        !excluded.has(f.id) &&
        adoptionAt(input.adoptions, f.id, serviceId, date) !== "導入中" &&
        statusAt(input.facilityEvents, f.id, date).state !== "閉館"
    )
    .flatMap((facility) => {
      const best = bases
        .map(({ caseStudy, base }) => ({ facility, caseStudy, similarity: compareFacilities(base, facility) }))
        .sort(bySimilarity)[0];
      return best && best.similarity.same.length >= minSame ? [best] : [];
    })
    .sort(bySimilarity);
}
