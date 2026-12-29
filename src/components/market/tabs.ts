// タブの一覧。足すときはここに1行足す（docs/portal-data-model.md）
import type { ComponentType } from "react";
import type { SheetName } from "@/lib/sheetSchema";
import {
  FitTab, HealthTab, OtaTab, PriceTab, ReviewTab, SiteTab,
} from "./DiagnosisTabs";
import {
  CandidateTab, ComparisonTab, EffectTab, FigureTab, ReportTab, RoiTab, SimilarCaseTab,
} from "./ProposalTabs";
import { CaseTab, ClosureTab, MapTab, OpeningTab, SearchTab, SimilarTab } from "./FacilityTabs";
import { HiringTab, PenetrationTab, RegionEventTab, SubsidyTab, TrendTab } from "./MarketTabs";
import SourceTab from "./SourceTab";
import type { TabProps } from "./ui";

export interface Tab {
  id: string;
  label: string;
  needs: SheetName[]; // そろっていないと表示しない
  uses: SheetName[]; // 無くても表示するが、そのぶんは出ないと知らせる
  Component: ComponentType<TabProps>;
}

export const TABS: Tab[] = [
  { id: "search", label: "施設検索", needs: ["施設台帳"], uses: ["組織", "施設の関係", "自社サービス", "導入状況", "施設の出来事"], Component: SearchTab },
  { id: "map", label: "営業地図", needs: ["施設台帳", "自社サービス", "導入状況"], uses: ["施設の出来事"], Component: MapTab },
  { id: "cases", label: "事例に似た施設", needs: ["施設台帳", "自社サービス", "導入事例"], uses: ["導入状況", "施設の出来事"], Component: CaseTab },
  { id: "similar", label: "似た施設", needs: ["施設台帳"], uses: [], Component: SimilarTab },
  { id: "openings", label: "開業・改装", needs: ["施設の出来事"], uses: ["施設台帳", "自社サービス"], Component: OpeningTab },
  { id: "closures", label: "閉館・休館", needs: ["施設の出来事"], uses: ["施設台帳"], Component: ClosureTab },
  { id: "penetration", label: "浸透率", needs: ["施設台帳", "自社サービス", "導入状況"], uses: ["組織", "施設の関係", "施設の出来事"], Component: PenetrationTab },
  { id: "trend", label: "市場の変化", needs: ["市場指標"], uses: [], Component: TrendTab },
  { id: "events", label: "地域の出来事", needs: ["地域の出来事"], uses: [], Component: RegionEventTab },
  { id: "hiring", label: "求人", needs: ["求人"], uses: ["施設台帳"], Component: HiringTab },
  { id: "subsidies", label: "補助金", needs: ["補助金", "施設台帳"], uses: ["自社サービス", "案件", "施設の出来事"], Component: SubsidyTab },
  { id: "sources", label: "収集の設定", needs: ["収集許可"], uses: [], Component: SourceTab },
];

export const DIAGNOSIS_TABS: Tab[] = [
  {
    id: "health", label: "健康診断", needs: ["施設台帳"],
    uses: ["サイト確認", "予約エンジン対応表", "掲載情報", "料金記録", "競合施設", "口コミ集計", "口コミ要点", "自社サービス", "相性条件", "施設のIT", "OTA診断"],
    Component: HealthTab,
  },
  { id: "site", label: "サイト・掲載情報", needs: ["施設台帳"], uses: ["サイト確認", "予約エンジン対応表", "掲載情報"], Component: SiteTab },
  { id: "price", label: "料金の比較", needs: ["施設台帳", "料金記録"], uses: ["競合施設"], Component: PriceTab },
  { id: "reviews", label: "口コミ", needs: ["施設台帳"], uses: ["口コミ集計", "口コミ要点", "不満と商材", "自社サービス"], Component: ReviewTab },
  { id: "fit", label: "商材との相性", needs: ["施設台帳", "自社サービス", "相性条件"], uses: ["施設のIT", "サイト確認", "予約エンジン対応表"], Component: FitTab },
  { id: "ota", label: "OTA診断", needs: ["施設台帳", "OTA診断"], uses: [], Component: OtaTab },
];

export const PROPOSAL_TABS: Tab[] = [
  { id: "cases", label: "似た事例", needs: ["施設台帳", "導入事例"], uses: ["自社サービス", "事例の公開"], Component: SimilarCaseTab },
  { id: "compare", label: "競合比較表", needs: ["競合比較", "自社サービス"], uses: [], Component: ComparisonTab },
  { id: "figures", label: "根拠の確認", needs: ["提案の数字"], uses: [], Component: FigureTab },
  { id: "report", label: "市場レポート", needs: ["施設台帳"], uses: ["市場指標", "地域の出来事", "導入事例", "事例の公開"], Component: ReportTab },
  { id: "roi", label: "効果の試算", needs: [], uses: [], Component: RoiTab },
  { id: "effect", label: "契約後の効果", needs: ["施設台帳", "目標", "実績"], uses: ["市場指標"], Component: EffectTab },
  { id: "candidates", label: "事例の候補", needs: ["施設台帳", "目標", "実績", "市場指標"], uses: [], Component: CandidateTab },
];
