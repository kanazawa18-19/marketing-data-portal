"use client";

// 提案と契約後のタブ: 似た事例・競合比較表・根拠の確認・市場レポート・試算・効果・事例の候補
import { useState } from "react";
import { achievedStreaks, caseCandidates, effectRows, type EffectRow } from "@/domain/effect";
import { comparisonTable, figureProblems, marketReport, similarCases } from "@/domain/proposal";
import { isInternalUrl } from "@/domain/provenance";
import { latestBy } from "@/domain/records";
import { simulate, type RoiInput } from "@/domain/roi";
import {
  Card, Empty, ExternalLink, Input, Paged, Reasons, Select, SourceNote,
  options, useFacility, useService, type TabProps,
} from "./ui";

export function SimilarCaseTab({ data, date }: TabProps) {
  const { facility, picker } = useFacility(data);
  const [serviceId, setServiceId] = useState("");
  const [publicOnly, setPublicOnly] = useState("");
  if (!facility) return <Empty>施設台帳に施設がありません。</Empty>;
  const found = similarCases(data, facility.id, serviceId, date).filter((c) => !publicOnly || c.isPublic);

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-3">
        {picker}
        <Select
          label="サービス"
          value={serviceId}
          onChange={setServiceId}
          options={[{ value: "", label: "すべて" }, ...data.services.map((s) => ({ value: s.id, label: s.name }))]}
        />
        <Select label="表示" value={publicOnly} onChange={setPublicOnly}
          options={[{ value: "", label: "社内の確認用（すべて）" }, { value: "1", label: "社外に出せるものだけ" }]} />
      </div>
      {found.length === 0 && <Empty>似た施設の事例はありません。</Empty>}
      <Paged
        key={`${facility.id}-${serviceId}-${publicOnly}`}
        items={found}
        render={(c) => (
          <Card key={c.caseStudy.id}>
            <p className="text-sm font-semibold">
              <span className={`text-xs px-1.5 py-0.5 rounded mr-2 ${c.isPublic ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700"}`}>
                {c.isPublic ? "社外に出せる" : "社内のみ"}
              </span>
              {c.caseStudy.title}
            </p>
            <Reasons items={c.similarity.same} />
            <Reasons items={c.similarity.different} tone="text-gray-500" />
            {c.caseStudy.url && <p className="text-xs"><ExternalLink href={c.caseStudy.url}>事例を開く</ExternalLink></p>}
            <SourceNote of={c.caseStudy.provenance} />
          </Card>
        )}
      />
    </div>
  );
}

export function ComparisonTab({ data, date }: TabProps) {
  const { serviceId, picker } = useService(data);
  const { rows, hidden } = comparisonTable(data, serviceId, date);
  const competitors = Array.from(new Set(rows.map((r) => r.competitor)));

  return (
    <div className="space-y-3">
      <div className="sm:max-w-xs">{picker}</div>
      {hidden > 0 && <p className="text-xs text-amber-700">出典か確認日が無い{hidden}件は出していません</p>}
      {rows.length === 0 && <Empty>出せる比較がありません。</Empty>}
      {competitors.map((name) => (
        <Card key={name}>
          <p className="text-sm font-semibold mb-1">{name} との比較</p>
          {rows.filter((r) => r.competitor === name).map((r, i) => (
            <div key={i} className="border-t border-gray-100 py-2">
              <p className="text-xs text-gray-500">{r.item}</p>
              <div className="grid gap-1 sm:grid-cols-2 text-sm">
                <p>自社: {r.ours || "未確認"}</p>
                <p>{name}: {r.theirs || "未確認"}</p>
              </div>
              <SourceNote of={r.provenance} />
              {r.stale && <p className="text-xs text-red-700">確認日が古いため、出す前に確かめ直してください</p>}
            </div>
          ))}
        </Card>
      ))}
    </div>
  );
}

export function FigureTab({ data, date }: TabProps) {
  const names = Array.from(new Set(data.figures.map((f) => f.proposal)));
  const [selected, setSelected] = useState("");
  const proposal = selected || names[0] || "";
  const figures = data.figures
    .filter((f) => f.proposal === proposal)
    .map((figure) => ({ figure, problems: figureProblems(figure, date) }));
  const ng = figures.filter((f) => f.problems.length).length;

  return (
    <div className="space-y-3">
      <div className="sm:max-w-md">
        <Select label="提案" value={proposal} onChange={setSelected} options={options(names)} />
      </div>
      {figures.length === 0 && <Empty>数字の登録がありません。</Empty>}
      {figures.length > 0 && (
        <p className="text-sm text-gray-700">{figures.length}件のうち、確かめ直しが要るもの {ng}件</p>
      )}
      {figures.map(({ figure: f, problems }, i) => (
        <Card key={i}>
          <p className="text-sm font-semibold">
            <span className={`text-xs px-1.5 py-0.5 rounded mr-2 ${f.basis === "実測" ? "bg-green-50 text-green-700" : "bg-yellow-50 text-yellow-700"}`}>
              {f.basis}
            </span>
            {f.item}: {f.value}{f.unit}
          </p>
          <Reasons items={problems} tone="text-red-700" />
          <SourceNote of={f.provenance} />
        </Card>
      ))}
    </div>
  );
}

export function ReportTab({ data, date }: TabProps) {
  const { facility, picker } = useFacility(data);
  if (!facility) return <Empty>施設台帳に施設がありません。</Empty>;
  const report = marketReport(data, facility.id, date)!;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-3 print:hidden">
        <div className="w-full sm:max-w-md">{picker}</div>
        <button
          onClick={() => window.print()}
          className="bg-indigo-600 text-white text-sm font-medium px-4 py-2 rounded-lg hover:bg-indigo-700"
        >
          印刷・PDFにする
        </button>
      </div>
      {report.cases.length > 0 && (
        <p className="text-xs text-amber-700 print:hidden">事例名はそのまま社外の紙に載ります。印刷する前に確かめてください。</p>
      )}
      <Card>
        <h2 className="text-base font-bold">{report.name} 様 市場レポート</h2>
        <p className="text-xs text-gray-500">{report.area} ・ {date} 時点。地域の集計値で、個別の施設の実績ではありません。</p>

        <h3 className="text-sm font-semibold mt-3">地域の動き（前年同月比）</h3>
        {report.trends.length === 0 && <p className="text-sm text-gray-500">出せる数字がありません。</p>}
        {report.trends.slice(0, 8).map((t) => (
          <div key={JSON.stringify([t.metric, t.areaKind, t.area])} className="break-inside-avoid">
            <p className="text-sm">
              {t.area} {t.metric}: {t.change! >= 0 ? "+" : ""}{(t.change! * 100).toFixed(1)}%（{t.current.month}）
            </p>
            <SourceNote of={t.current.provenance} external />
          </div>
        ))}

        <h3 className="text-sm font-semibold mt-3">今後半年の地域の出来事</h3>
        {report.events.length === 0 && <p className="text-sm text-gray-500">登録されている出来事はありません。</p>}
        {report.events.slice(0, 8).map((e, i) => (
          <div key={i} className="break-inside-avoid">
            <p className="text-sm">{e.start} {e.city} {e.name}</p>
            <SourceNote of={e.provenance} external />
          </div>
        ))}

        {report.cases.length > 0 && (
          <>
            <h3 className="text-sm font-semibold mt-3">公開している導入事例</h3>
            {report.cases.slice(0, 5).map((c) => (
              <p key={c.id} className="text-sm break-all">
                {isInternalUrl(c.url) ? c.title : <ExternalLink href={c.url}>{c.title}</ExternalLink>}
              </p>
            ))}
          </>
        )}
      </Card>
    </div>
  );
}

const ROI_FIELDS: { key: keyof RoiInput; label: string }[] = [
  { key: "monthlyFee", label: "月額費用（円）" },
  { key: "initialFee", label: "初期費用（円）" },
  { key: "price", label: "予約1件の単価（円）" },
  { key: "marginRate", label: "単価のうち手元に残る割合（%）" },
  { key: "extraBookings", label: "導入で増える月の予約件数" },
];

export function RoiTab() {
  const [values, setValues] = useState<Partial<Record<keyof RoiInput, string>>>({});
  // 出どころを言えない数字は仮定のまま扱う
  const [measured, setMeasured] = useState<Partial<Record<keyof RoiInput, boolean>>>({});
  const input = Object.fromEntries(
    ROI_FIELDS.map(({ key }) => [key, values[key]?.trim() ? Number(values[key]) : null])
  ) as unknown as RoiInput;
  const result = simulate(input);
  const show = (v: number | null, unit: string) => (v === null ? "出せない" : `${Math.round(v).toLocaleString()}${unit}`);

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        {ROI_FIELDS.map(({ key, label }) => (
          <div key={key} className="space-y-1">
            <Input label={label} type="number" value={values[key] ?? ""} onChange={(v) => setValues({ ...values, [key]: v })} />
            <label className="flex items-center gap-2 min-h-11 text-xs text-gray-600">
              <input type="checkbox" checked={measured[key] ?? false}
                onChange={(e) => setMeasured({ ...measured, [key]: e.target.checked })} />
              実測の値（外すと仮定）
            </label>
          </div>
        ))}
      </div>
      <Card>
        <p className="text-sm">月額をまかなうのに必要な予約: <b>{show(result.neededBookings, "件／月")}</b></p>
        <p className="text-sm">月の差し引き: <b>{show(result.monthlyGain, "円")}</b></p>
        <p className="text-sm">初期費用の回収: <b>{show(result.paybackMonths, "か月")}</b></p>
        <Reasons items={result.notes} tone="text-amber-700" />
        <p className="text-xs text-gray-500 mt-2">
          前提: {ROI_FIELDS.filter((f) => input[f.key] !== null)
            .map((f) => `${f.label} ${values[f.key]}（${measured[f.key] ? "実測" : "仮定"}）`)
            .join("、") || "未入力"}
        </p>
        <p className="text-xs text-gray-500">試算であり、効果を約束するものではありません。</p>
      </Card>
    </div>
  );
}

const signed = (v: number | null) => (v === null ? "不明" : `${v >= 0 ? "+" : ""}${(v * 100).toFixed(1)}%`);
const points = (v: number | null) => (v === null ? "不明" : `${v >= 0 ? "+" : ""}${(v * 100).toFixed(1)}ポイント`);

function EffectDetail({ row }: { row: EffectRow }) {
  const value = (v: number | null) => (v === null ? "取れていない" : `${v.toLocaleString()}${row.unit}`);
  return (
    <>
      <p className="text-sm">
        目標 {row.goal.target === null ? "未設定" : `${row.goal.target.toLocaleString()}${row.unit}${row.goal.direction ?? "（良い向きが不明）"}`}
        {" ／ "}実績 {value(row.actual)}
      </p>
      <p className="text-xs text-gray-700">
        前年同月 {value(row.lastYear)}（{signed(row.change)}） ・ 地域の前年同月比 {signed(row.regionChange)} ・ 地域との差 {points(row.gap)}
      </p>
    </>
  );
}

export function EffectTab({ data, date }: TabProps) {
  const { facility, picker } = useFacility(data);
  if (!facility) return <Empty>施設台帳に施設がありません。</Empty>;
  const rows = effectRows(data, facility, date);
  const services = new Map(data.services.map((s) => [s.id, s.name]));
  // 出典は、判定に使った行（取得日がいちばん新しいもの）を出す
  const actuals = latestBy(data.actuals.filter((a) => a.facilityId === facility.id), (a) => [a.metric, a.month], date);

  return (
    <div className="space-y-3">
      <div className="sm:max-w-md">{picker}</div>
      <p className="text-xs text-gray-500">
        地域との差は、地域全体の動きを引いた参考値です。差の理由は分からないため、導入の効果とは断定できません。
        目標には単位の欄が無いため、実績の単位と同じ前提で比べています。
      </p>
      {rows.length === 0 && <Empty>この施設の目標の登録がありません。</Empty>}
      {achievedStreaks(rows, date).filter((s) => s.months > 0).map((s) => (
        <p key={`${s.serviceId} ${s.metric}`} className="text-sm text-green-700">
          ✓ {s.serviceId && `${services.get(s.serviceId) ?? s.serviceId}・`}{s.metric}: {s.latest} まで{s.months}か月続けて目標を達成
        </p>
      ))}
      <Paged
        key={facility.id}
        items={[...rows].reverse()}
        render={(r, i) => (
          <Card key={i}>
            <p className="text-sm font-semibold">
              <span className={`text-xs px-1.5 py-0.5 rounded mr-2 ${r.achieved ? "bg-green-50 text-green-700" : "bg-gray-100 text-gray-700"}`}>
                {r.pending ? "集計中" : r.achieved === null ? "判定できない" : r.achieved ? "✓ 達成" : "未達成"}
              </span>
              {r.goal.month} {r.goal.metric}
              {r.goal.serviceId && <span className="text-xs text-gray-500 ml-2">{services.get(r.goal.serviceId) ?? r.goal.serviceId}</span>}
            </p>
            <EffectDetail row={r} />
            {actuals
              .filter((a) => a.metric === r.goal.metric && a.month === r.goal.month)
              .map((a, n) => <SourceNote key={n} of={a.provenance} label="実績" />)}
          </Card>
        )}
      />
    </div>
  );
}

export function CandidateTab({ data, date }: TabProps) {
  const { candidates, noRegion } = caseCandidates(data, date);
  const services = new Map(data.services.map((s) => [s.id, s.name]));

  return (
    <div className="space-y-3">
      <p className="text-xs text-gray-500">
        社内の確認用です。直近の月に目標を達成し、前年同月比が地域より良い施設を並べます。導入の効果とは断定できず、公開には施設の許可が要ります。
      </p>
      {noRegion > 0 && <p className="text-xs text-amber-700">地域の数字と比べられない達成{noRegion}件は含めていません</p>}
      {candidates.length === 0 && <Empty>候補はありません。</Empty>}
      <Paged
        items={candidates}
        render={({ facility, row }) => (
          <Card key={`${facility.id} ${row.goal.serviceId} ${row.goal.metric}`}>
            <p className="text-sm font-semibold">
              {facility.name} ・ {row.goal.metric}（{row.goal.month}）
              {row.goal.serviceId && <span className="text-xs text-gray-500 ml-2">{services.get(row.goal.serviceId) ?? row.goal.serviceId}</span>}
            </p>
            <EffectDetail row={row} />
          </Card>
        )}
      />
    </div>
  );
}
