"use client";

// 収集の許可状況（ADD-184）。画面は読むだけで、切り替えはシートで行う
import { Card, Empty, ExternalLink, type TabProps } from "./ui";

export default function SourceTab({ data }: TabProps) {
  return (
    <div className="space-y-3">
      <p className="text-xs text-gray-500">状態が「許可」の取得元だけを収集します。変えるのはシート「収集許可」です。</p>
      {data.sources.length === 0 && <Empty>取得元の登録がありません。</Empty>}
      {data.sources.map((s) => (
        <Card key={s.id}>
          <p className="text-sm font-semibold">
            <span className={`text-xs px-1.5 py-0.5 rounded mr-2 ${s.state === "許可" ? "bg-green-50 text-green-700" : "bg-gray-100 text-gray-600"}`}>
              {s.state}
            </span>
            {s.name}
          </p>
          <p className="text-xs text-gray-700">目的: {s.purpose || "未記入"} ・ 頻度: {s.intervalDays ? `${s.intervalDays}日ごと` : "未記入"} ・ 取込先: {s.target || "未記入"}</p>
          <p className="text-xs text-gray-700">
            {s.url ? <ExternalLink href={s.url}>取得元</ExternalLink> : "取得元URLなし"}{" "}
            {s.termsUrl ? <ExternalLink href={s.termsUrl}>規約</ExternalLink> : "規約URLなし"}
            {` ・ 規約の確認日 ${s.termsCheckedOn || "未記入"}`}
          </p>
          <p className="text-xs text-gray-500">最終実行: {s.lastRun || "なし"} {s.lastResult}</p>
        </Card>
      ))}
    </div>
  );
}
