"use client";

import TabPage from "@/components/market/TabPage";
import { PROPOSAL_TABS } from "@/components/market/tabs";

export default function ProposalPage() {
  return <TabPage title="提案・効果" path="/proposal/" tabs={PROPOSAL_TABS} />;
}
