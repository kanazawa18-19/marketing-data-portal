"use client";

import TabPage from "@/components/market/TabPage";
import { TABS } from "@/components/market/tabs";

export default function MarketPage() {
  return <TabPage title="市場・施設" path="/market/" tabs={TABS} />;
}
