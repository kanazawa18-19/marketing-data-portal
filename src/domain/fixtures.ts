// テスト用の架空データ
import { makeProvenance } from "./provenance";
import type { Adoption, Facility, FacilityEvent, Service } from "./types";

export const source = makeProvenance("https://example.com/source", "2026-01-10", "確認済み");

export const facility = (over: Partial<Facility> = {}): Facility => ({
  id: "F1", name: "架空温泉ホテル", prefecture: "長野県", city: "架空市", lat: 36, lng: 138,
  type: "旅館", rooms: 50, priceRange: "中", onsen: "有", crmUrl: "", provenance: source, ...over,
});

export const adoption = (over: Partial<Adoption> = {}): Adoption => ({
  facilityId: "F1", serviceId: "S1", state: "導入中", start: "2025-01-01", end: "", provenance: source, ...over,
});

export const facilityEvent = (over: Partial<FacilityEvent> = {}): FacilityEvent => ({
  facilityId: "F1", facilityName: "", prefecture: "長野県", kind: "閉館", date: "2025-06-01",
  endDate: "", note: "", provenance: source, ...over,
});

export const service = (over: Partial<Service> = {}): Service => ({
  id: "S1", name: "架空サービス", leadDays: 90, provenance: source,
  conditions: { types: [], prefectures: [], minRooms: null, maxRooms: null }, ...over,
});
