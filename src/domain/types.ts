import type { Sourced } from "./provenance";

// 空文字と null は「データが無い」。0 や「いいえ」とは区別する

export interface Facility extends Sourced {
  id: string; // 施設の共通番号
  name: string;
  prefecture: string;
  city: string;
  lat: number | null;
  lng: number | null;
  type: string;
  rooms: number | null;
  priceRange: string;
  onsen: string; // "有" | "無" | ""
  crmUrl: string;
}

export interface Organization extends Sourced {
  id: string;
  name: string;
  kind: string;
}

export const ROLES = ["法人", "ブランド", "チェーン", "所有者", "運営受託"] as const;
export type Role = (typeof ROLES)[number];

export interface Relation extends Sourced {
  facilityId: string;
  role: Role;
  orgId: string;
  start: string;
  end: string;
}

/** 施設の条件。空欄は「条件なし」 */
export interface Conditions {
  types: string[];
  prefectures: string[];
  minRooms: number | null;
  maxRooms: number | null;
}

export interface Service extends Sourced {
  id: string;
  name: string;
  conditions: Conditions;
  leadDays: number | null; // 開業日の何日前までに提案したいか
}

export const ADOPTION_STATES = ["導入中", "提案中", "未導入", "解約"] as const;
export type AdoptionState = (typeof ADOPTION_STATES)[number];

export interface Adoption extends Sourced {
  facilityId: string;
  serviceId: string;
  state: AdoptionState;
  start: string;
  end: string;
}

export interface CaseStudy extends Sourced {
  id: string;
  serviceId: string;
  facilityId: string;
  title: string;
  url: string;
}

export interface MarketPoint extends Sourced {
  metric: string;
  areaKind: string;
  area: string;
  month: string;
  value: number | null;
  unit: string;
  sample: number | null;
}

export interface RegionEvent extends Sourced {
  kind: string;
  prefecture: string;
  city: string;
  name: string;
  start: string;
  end: string;
  detail: string;
}

export interface JobPosting extends Sourced {
  facilityId: string;
  job: string;
  start: string;
  end: string;
  headcount: number | null;
}

export interface Subsidy extends Sourced {
  id: string;
  name: string;
  deadline: string;
  conditions: Conditions;
  serviceIds: string[];
  note: string;
}

export interface Deal extends Sourced {
  id: string;
  facilityId: string;
  serviceId: string;
  state: string;
  crmUrl: string;
}

export const EVENT_KINDS = ["閉館", "休館", "再開", "新規開業", "改装", "ブランド変更"] as const;
export type FacilityEventKind = (typeof EVENT_KINDS)[number];

export interface FacilityEvent extends Sourced {
  facilityId: string; // 開業前などで番号が無ければ空
  facilityName: string;
  prefecture: string;
  kind: FacilityEventKind;
  date: string;
  endDate: string;
  note: string;
}

/** 収集の取得元（ADD-184）。状態が「許可」と書かれたもの以外は停止 */
export interface CollectionSource {
  id: string;
  name: string;
  url: string;
  purpose: string;
  termsUrl: string;
  termsCheckedOn: string;
  intervalDays: number | null;
  state: "許可" | "停止";
  target: string;
  lastRun: string;
  lastResult: string;
}

export interface PortalData {
  sources: CollectionSource[];
  facilities: Facility[];
  organizations: Organization[];
  relations: Relation[];
  services: Service[];
  adoptions: Adoption[];
  cases: CaseStudy[];
  market: MarketPoint[];
  regionEvents: RegionEvent[];
  jobs: JobPosting[];
  subsidies: Subsidy[];
  deals: Deal[];
  facilityEvents: FacilityEvent[];
}
