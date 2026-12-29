"use client";

// 市場のタブ: 浸透率・市場の変化・地域の出来事・求人・補助金
import { useState } from "react";
import { hiringSignals } from "@/domain/hiring";
import { yearOverYear } from "@/domain/marketTrend";
import { penetration, type GroupBy } from "@/domain/penetration";
import { PREFECTURES } from "@/domain/prefectures";
import { upcomingEvents } from "@/domain/regionEvents";
import { subsidyViews } from "@/domain/subsidies";
import {
  Card, Empty, ExternalLink, Input, Paged, Reasons, Select, SourceList, SourceNote,
  options, percent, useService, type TabProps,
} from "./ui";

export function PenetrationTab({ data, date }: TabProps) {
  const { serviceId, picker } = useService(data);
  const [groupBy, setGroupBy] = useState<GroupBy>("地域");
  const rows = penetration({ ...data, serviceId, groupBy, date });
  const records = data.adoptions.filter((a) => a.serviceId === serviceId);

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 sm:max-w-md gap-3">
        {picker}
        <Select label="分け方" value={groupBy} onChange={(v) => setGroupBy(v as GroupBy)} options={options(["地域", "チェーン", "規模"])} />
      </div>
      <p className="text-xs text-gray-500">分母は施設台帳にある施設（閉館を除く）で、市場全体ではありません。</p>
      <SourceList items={records} />
      {rows.length === 0 ? (
        <Empty>対象の施設がありません。</Empty>
      ) : (
        <div className="overflow-x-auto bg-white rounded-xl border border-gray-200">
          <table className="w-full text-sm text-gray-900 whitespace-nowrap">
            <thead className="text-xs text-gray-500">
              <tr>
                {[groupBy, "導入中", "分母", "状況不明", "判明分の率", "全体では最低"].map((h) => (
                  <th key={h} className="px-3 py-2 text-left font-medium">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.group} className="border-t border-gray-100">
                  <td className="px-3 py-2">{r.group}</td>
                  <td className="px-3 py-2">{r.rateOfKnown === null ? "不明" : r.adopted}</td>
                  <td className="px-3 py-2">{r.total}</td>
                  <td className="px-3 py-2">{r.unknown}</td>
                  <td className="px-3 py-2 font-medium">{percent(r.rateOfKnown)}</td>
                  <td className="px-3 py-2">{percent(r.rateFloor)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function TrendTab({ data, date }: TabProps) {
  const [min, setMin] = useState("30");
  const trends = yearOverYear(data.market, Number(min) || 0, date);
  const compared = trends.filter((t) => t.change !== null);
  const skipped = trends.filter((t) => t.change === null);

  return (
    <div className="space-y-3">
      <div className="max-w-[12rem]">
        <Input label="比べる最小の母数" type="number" value={min} onChange={setMin} />
      </div>
      <p className="text-xs text-gray-500">地域の集計値の前年同月比です。個別の施設の実績ではありません。</p>
      {compared.length === 0 && <Empty>比べられる指標がありません。</Empty>}
      <Paged
        items={compared}
        render={(t) => (
          <Card key={JSON.stringify([t.metric, t.areaKind, t.area])}>
            <p className="text-xs text-gray-500">{t.areaKind} {t.area}（地域の集計値）</p>
            <p className="text-sm font-semibold">
              {t.metric} {t.change! >= 0 ? "+" : ""}{(t.change! * 100).toFixed(1)}%
            </p>
            {[t.previous!, t.current].map((p) => (
              <p key={p.month} className="text-xs flex flex-wrap gap-2 mt-1">
                <span>{p.month}: {p.value}{p.unit}（母数 {p.sample}）</span>
                <SourceNote of={p.provenance} />
              </p>
            ))}
          </Card>
        )}
      />
      {skipped.length > 0 && (
        <details className="text-xs text-gray-600">
          <summary className="cursor-pointer">比べなかった指標 {skipped.length}件</summary>
          <ul className="mt-2 space-y-2">
            {skipped.map((t) => (
              <li key={JSON.stringify([t.metric, t.areaKind, t.area])}>
                {t.area} {t.metric}: {t.excluded.join("、")}
                <br />
                <SourceNote of={t.current.provenance} />
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

export function RegionEventTab({ data, date }: TabProps) {
  const [prefecture, setPrefecture] = useState("");
  const [days, setDays] = useState("90");
  const events = upcomingEvents(data.regionEvents, date, Number(days), prefecture);

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 sm:max-w-md gap-3">
        <Select label="都道府県" value={prefecture} onChange={setPrefecture} options={options(PREFECTURES, "すべて")} />
        <Select
          label="期間"
          value={days}
          onChange={setDays}
          options={["30", "90", "180", "365"].map((d) => ({ value: d, label: `${d}日以内` }))}
        />
      </div>
      {events.length === 0 && <Empty>登録されている出来事はありません（起きないという意味ではありません）。</Empty>}
      <Paged
        key={`${prefecture}-${days}`}
        items={events}
        render={(e, i) => (
          <Card key={i}>
            <p className="text-xs text-gray-500">{e.kind} ・ {e.prefecture}{e.city} ・ {e.start}{e.end && `〜${e.end}`}</p>
            <p className="text-sm font-semibold">{e.name}</p>
            {e.detail && <p className="text-xs text-gray-700">{e.detail}</p>}
            <SourceNote of={e.provenance} />
          </Card>
        )}
      />
    </div>
  );
}

export function HiringTab({ data, date }: TabProps) {
  const signals = hiringSignals(data.jobs, date);
  const facilities = new Map(data.facilities.map((f) => [f.id, f]));

  return (
    <div className="space-y-3">
      <p className="text-xs text-gray-500">求人の記録から見た手がかりです。記録の無い施設は、不足がないとは限りません。</p>
      {signals.length === 0 && <Empty>該当する求人の記録がありません。</Empty>}
      <Paged
        items={signals}
        render={(s) => {
          const f = facilities.get(s.facilityId);
          return (
            <Card key={s.facilityId}>
              <p className="text-sm font-semibold">{f?.name ?? `${s.facilityId}（台帳に無い番号）`}</p>
              <p className="text-xs text-gray-500 mb-1">{f?.prefecture}</p>
              <Reasons items={s.reasons} />
              <SourceList items={s.postings} />
              {f?.crmUrl && <p className="text-xs mt-1"><ExternalLink href={f.crmUrl}>CRMで見る</ExternalLink></p>}
            </Card>
          );
        }}
      />
    </div>
  );
}

export function SubsidyTab({ data, date }: TabProps) {
  const views = subsidyViews({ ...data, date });
  const services = new Map(data.services.map((s) => [s.id, s.name]));

  return (
    <div className="space-y-3">
      <p className="text-xs text-gray-500">対象になりうる候補です。対象かどうかは公募要領で確認してください。</p>
      {views.length === 0 && <Empty>締切前の補助金の登録がありません。</Empty>}
      {views.map(({ subsidy: s, daysLeft, candidates }) => (
        <Card key={s.id}>
          <p className="text-sm font-semibold">{s.name}</p>
          <p className="text-xs text-gray-700">
            {daysLeft === null ? "締切不明" : `締切 ${s.deadline}（あと${daysLeft}日）`}
            {s.serviceIds.length > 0 && ` ・ 関連: ${s.serviceIds.map((id) => services.get(id) ?? id).join("・")}`}
          </p>
          {s.note && <p className="text-xs text-gray-700">{s.note}</p>}
          <SourceNote of={s.provenance} />
          <details className="mt-2">
            <summary className="cursor-pointer text-xs text-indigo-600">対象になりうる施設 {candidates.length}件</summary>
            <div className="mt-2">
              <Paged
                items={candidates}
                size={20}
                render={({ facility: f, check, deals }) => (
                  <div key={f.id} className="border-t border-gray-100 pt-2">
                    <p className="text-sm">{f.name}</p>
                    <Reasons items={check.matched} />
                    <Reasons items={check.unknown.map((u) => `要確認: ${u}`)} tone="text-amber-700" />
                    <SourceNote of={f.provenance} label="施設情報" />
                    {deals.map((d) => (
                      <p key={d.id} className="text-xs flex flex-wrap gap-2">
                        <span>案件 {d.id}（{services.get(d.serviceId) ?? d.serviceId}・{d.state || "状態不明"}）</span>
                        {d.crmUrl && <ExternalLink href={d.crmUrl}>CRMで見る</ExternalLink>}
                        <SourceNote of={d.provenance} />
                      </p>
                    ))}
                  </div>
                )}
              />
            </div>
          </details>
        </Card>
      ))}
    </div>
  );
}
