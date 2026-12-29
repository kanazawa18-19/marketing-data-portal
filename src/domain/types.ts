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

export const PAGE_KINDS = ["公式サイト", "予約ページ"] as const;
export type PageKind = (typeof PAGE_KINDS)[number];

/** 公開ページを1回読んだ結果（ADD-015/019/022/023）。読めなかった項目は空 */
export interface SiteCheck extends Sourced {
  facilityId: string;
  kind: PageKind;
  url: string;
  result: string; // HTTPの番号、または「接続失敗」。空は未確認
  title: string;
  viewport: string; // "有" | "無" | ""
  languages: string[];
  links: string[];
  phones: string[];
}

export const LISTING_MEDIA = ["公式", "Google"] as const;

export interface Listing extends Sourced {
  facilityId: string;
  media: (typeof LISTING_MEDIA)[number];
  name: string;
  phone: string;
  url: string;
}

export interface EngineRule {
  name: string;
  pattern: string;
}

export interface Competitor {
  facilityId: string;
  competitorId: string;
}

export interface Price extends Sourced {
  facilityId: string;
  channel: string; // 「公式」か予約サイト名
  stayDate: string;
  guests: number | null;
  meal: string;
  cancel: string;
  price: number | null; // 1泊1室の税込合計
  vacancy: string; // "有" | "無" | ""
}

export interface ItItem extends Sourced {
  facilityId: string;
  item: string;
  value: string;
}

export interface FitRule {
  serviceId: string;
  item: string;
  mode: "必要" | "不可";
  values: string[]; // 必要で空なら「何か使っていればよい」
}

export interface ReviewStat extends Sourced {
  facilityId: string;
  media: string;
  month: string;
  count: number | null;
  score: number | null;
  foreign: number | null;
}

export interface ReviewPoint extends Sourced {
  facilityId: string;
  month: string;
  category: string;
  count: number | null;
  summary: string;
}

export interface ComplaintProduct {
  category: string;
  serviceId: string;
  note: string;
}

export interface OtaRun {
  facilityId: string;
  date: string;
  sheetUrl: string;
}

export interface CasePublication {
  caseId: string;
  publicOk: boolean;
  checkedOn: string;
}

export interface Comparison extends Sourced {
  serviceId: string;
  item: string;
  ours: string;
  competitor: string;
  theirs: string;
}

export interface ProposalFigure extends Sourced {
  proposal: string;
  item: string;
  value: string;
  unit: string;
  basis: "実測" | "仮定";
  expiresOn: string;
}

export interface Goal {
  facilityId: string;
  serviceId: string;
  metric: string;
  month: string;
  target: number | null;
  direction: "以上" | "以下" | null; // null は書き間違いで向きが分からない
}

export interface Actual extends Sourced {
  facilityId: string;
  metric: string;
  month: string;
  value: number | null;
  unit: string;
}

export interface PortalData {
  siteChecks: SiteCheck[];
  listings: Listing[];
  engineRules: EngineRule[];
  competitors: Competitor[];
  prices: Price[];
  itItems: ItItem[];
  fitRules: FitRule[];
  reviewStats: ReviewStat[];
  reviewPoints: ReviewPoint[];
  complaintProducts: ComplaintProduct[];
  otaRuns: OtaRun[];
  casePublications: CasePublication[];
  comparisons: Comparison[];
  figures: ProposalFigure[];
  goals: Goal[];
  actuals: Actual[];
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
