// Google ビジネスプロフィールと公式の情報の食い違い（ADD-016）
import { latestBy } from "./records";
import type { Listing } from "./types";

const name = (v: string) => v.normalize("NFKC").toLowerCase().replace(/[\s・･]/g, "");
const phone = (v: string) => v.normalize("NFKC").replace(/^\s*\+81[\s-]*/, "0").replace(/\D/g, "");
const url = (v: string) =>
  v.toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/[?#].*$/, "").replace(/\/(index\.html?)?$/, "");

const FIELDS = [
  { label: "施設名", key: "name", normalize: name },
  { label: "電話番号", key: "phone", normalize: phone },
  { label: "公式URL", key: "url", normalize: url },
] as const;

export interface ListingCheck {
  field: string;
  official: string;
  google: string;
  result: "一致" | "違う" | "取れていない";
}

export function compareListings(listings: Listing[], facilityId: string, date: string) {
  const own = latestBy(listings.filter((l) => l.facilityId === facilityId), (l) => [l.media], date);
  const official = own.find((l) => l.media === "公式") ?? null;
  const google = own.find((l) => l.media === "Google") ?? null;
  const checks: ListingCheck[] = FIELDS.map(({ label, key, normalize }) => {
    const a = official?.[key] ?? "";
    const b = google?.[key] ?? "";
    const result = !a || !b ? "取れていない" : normalize(a) === normalize(b) ? "一致" : "違う";
    return { field: label, official: a, google: b, result };
  });
  return { official, google, checks };
}
