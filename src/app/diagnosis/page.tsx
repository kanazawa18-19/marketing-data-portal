"use client";

import TabPage from "@/components/market/TabPage";
import { DIAGNOSIS_TABS } from "@/components/market/tabs";

export default function DiagnosisPage() {
  return <TabPage title="施設の診断" path="/diagnosis/" tabs={DIAGNOSIS_TABS} />;
}
