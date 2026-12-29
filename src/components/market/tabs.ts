// タブの一覧。足すときはここに1行足す（docs/portal-data-model.md）
import type { ComponentType } from "react";
import type { SheetName } from "@/lib/sheetSchema";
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
