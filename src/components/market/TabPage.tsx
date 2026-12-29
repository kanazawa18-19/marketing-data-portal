"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import Navigation from "@/components/Navigation";
import type { Tab } from "@/components/market/tabs";
import { Card, Input } from "@/components/market/ui";
import { todayJst } from "@/domain/dates";
import { useGoogleAuth } from "@/hooks/useGoogleAuth";
import type { LoadedData, SheetProblem } from "@/lib/portalData";
import { fetchPortalData } from "@/lib/portalSheets";

function Problem({ problem }: { problem: SheetProblem }) {
  return (
    <li>
      シート「{problem.sheet}」
      {problem.missingColumns ? `に列が足りません: ${problem.missingColumns.join("、")}` : "がありません"}
    </li>
  );
}

function TabContent({ title, path, tabs }: Props) {
  const { accessToken, ready } = useGoogleAuth();
  const router = useRouter();
  const tabId = useSearchParams().get("tab");
  const [loaded, setLoaded] = useState<LoadedData | null>(null);
  const [error, setError] = useState("");
  const [date, setDate] = useState("");

  useEffect(() => {
    if (!ready) return;
    if (!accessToken) { router.push("/"); return; }
    fetchPortalData(accessToken)
      .then(setLoaded)
      .catch((e) => setError(e.message));
  }, [accessToken, ready, router]);

  const tab = tabs.find((t) => t.id === tabId) ?? tabs[0];
  const baseDate = date || todayJst();
  const blocking = loaded?.problems.filter((p) => tab.needs.includes(p.sheet)) ?? [];
  const partial = loaded?.problems.filter((p) => tab.uses.includes(p.sheet)) ?? [];
  const sheets = [...tab.needs, ...tab.uses];
  const issues = loaded?.issues.filter((i) => sheets.includes(i.sheet)) ?? [];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3 print:hidden">
        <h1 className="text-xl font-bold text-gray-900">{title}</h1>
        <div className="w-44">
          <Input label="基準日" type="date" value={baseDate} onChange={setDate} />
        </div>
      </div>

      <div className="flex gap-2 overflow-x-auto pb-1 print:hidden">
        {tabs.map((t) => (
          <Link
            key={t.id}
            href={`${path}?tab=${t.id}`}
            aria-current={t.id === tab.id ? "page" : undefined}
            className={`shrink-0 px-3 py-2 rounded-lg text-xs font-medium ${
              t.id === tab.id ? "bg-indigo-600 text-white" : "bg-white text-gray-600 border border-gray-200 hover:border-gray-300"
            }`}
          >
            {t.label}
          </Link>
        ))}
      </div>

      {error ? (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 text-sm text-red-700">{error}</div>
      ) : !loaded ? (
        <div className="flex items-center gap-2 text-sm text-gray-500 py-12 justify-center">
          <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-indigo-400" />
          データを読み込み中...
        </div>
      ) : blocking.length > 0 ? (
        <Card>
          <p className="text-sm font-semibold mb-2">準備がまだです</p>
          <ul className="list-disc pl-5 text-sm">
            {[...blocking, ...partial].map((p) => <Problem key={p.sheet} problem={p} />)}
          </ul>
        </Card>
      ) : (
        <>
          {partial.length > 0 && (
            <ul className="print:hidden bg-amber-50 border border-amber-200 rounded-lg p-3 pl-7 list-disc text-xs text-amber-800">
              {partial.map((p) => <Problem key={p.sheet} problem={p} />)}
            </ul>
          )}
          {issues.length > 0 && (
            <details className="text-xs text-amber-800 print:hidden">
              <summary className="cursor-pointer">読めなかったデータ {issues.length}件</summary>
              <ul className="list-disc pl-5 mt-1">
                {issues.slice(0, 100).map((i, n) => (
                  <li key={n}>{i.sheet} {i.line}行目: {i.message}</li>
                ))}
              </ul>
            </details>
          )}
          <tab.Component key={tab.id} data={loaded.data} date={baseDate} />
        </>
      )}
    </div>
  );
}

interface Props {
  title: string;
  path: string;
  tabs: Tab[];
}

/** 「市場・施設」「施設の診断」「提案・効果」で共通の画面 */
export default function TabPage(props: Props) {
  return (
    <>
      <Navigation />
      <Suspense fallback={<p className="text-sm text-gray-500 p-8 text-center">読み込み中...</p>}>
        <TabContent {...props} />
      </Suspense>
    </>
  );
}
