"use client";

// 施設の診断のタブ: 健康診断・サイト・料金・口コミ・商材との相性・OTA診断
import Link from "next/link";
import { useState } from "react";
import { healthCheck, type HealthStatus } from "@/domain/health";
import { itFit, type Fit } from "@/domain/itFit";
import { compareListings } from "@/domain/listing";
import { compareOtaSheets, parseOtaSheet, readability, spreadsheetId, summarize, type OtaSection } from "@/domain/otaSheet";
import { channelGaps, competitorPrices, type PriceRow } from "@/domain/price";
import { MIN_REVIEWS, complaintCount, complaints, foreignIncrease, scoreDecline, type ReviewJudgement } from "@/domain/reviews";
import { entryState, siteChecksAt, siteFindings } from "@/domain/site";
import { useGoogleAuth } from "@/hooks/useGoogleAuth";
import { fetchOtaRows } from "@/lib/portalSheets";
import {
  Card, Empty, ExternalLink, Paged, Reasons, SourceList, SourceNote,
  useFacility, type TabProps,
} from "./ui";

const STATUS: Record<HealthStatus, string> = {
  候補あり: "bg-amber-100 text-amber-800",
  候補なし: "bg-green-50 text-green-700",
  一部取れていない: "bg-gray-100 text-gray-700",
  取れていない: "bg-gray-200 text-gray-700",
  参考: "bg-indigo-50 text-indigo-700",
};

const FIT: Record<Fit, string> = {
  満たす: "bg-green-50 text-green-700",
  満たさない: "bg-red-50 text-red-700",
  分からない: "bg-gray-100 text-gray-700",
};

function Badge({ tone, children }: { tone: string; children: string }) {
  return <span className={`inline-block text-xs px-1.5 py-0.5 rounded mr-2 ${tone}`}>{children}</span>;
}

const NoFacility = () => <Empty>施設台帳に施設がありません。</Empty>;

export function HealthTab({ data, date }: TabProps) {
  const { facility, picker } = useFacility(data);
  if (!facility) return <NoFacility />;
  const items = healthCheck(data, facility.id, date);
  const missing = items.filter((i) => i.status === "取れていない" || i.status === "一部取れていない").length;

  return (
    <div className="space-y-3">
      <div className="sm:max-w-md">{picker}</div>
      <p className="text-sm text-gray-700">
        課題の候補 {items.filter((i) => i.status === "候補あり").length}件 ・ 取れていない項目がある診断 {missing}件
      </p>
      <div className="grid gap-3 md:grid-cols-2">
        {items.map((item) => (
          <Card key={item.label}>
            <p className="text-sm font-semibold">
              <Badge tone={STATUS[item.status]}>{item.status}</Badge>
              {item.label}
            </p>
            <Reasons items={item.details} />
            {item.records.length > 0 && <SourceList items={item.records} />}
            {item.tab !== "health" && (
              <p className="text-xs mt-1">
                <Link href={`/diagnosis/?tab=${item.tab}`} className="inline-flex items-center min-h-11 text-indigo-600 underline underline-offset-2">
                  くわしく見る →
                </Link>
              </p>
            )}
          </Card>
        ))}
      </div>
    </div>
  );
}

export function SiteTab({ data, date }: TabProps) {
  const { facility, picker } = useFacility(data);
  if (!facility) return <NoFacility />;
  const checks = siteChecksAt(data.siteChecks, facility.id, date);
  const site = siteFindings(checks, data.engineRules);
  const listing = compareListings(data.listings, facility.id, date);

  return (
    <div className="space-y-3">
      <div className="sm:max-w-md">{picker}</div>
      <Card>
        <p className="text-sm font-semibold mb-1">予約の入口</p>
        {checks.length === 0 && <p className="text-sm text-gray-500">取れていない</p>}
        {checks.map((c) => (
          <p key={`${c.kind} ${c.url}`} className="text-sm flex flex-wrap items-center gap-2 break-all">
            <span>{c.kind}: {entryState(c.result)}{c.result && `（${c.result}）`}</span>
            <ExternalLink href={c.url}>開く</ExternalLink>
            <SourceNote of={c.provenance} />
          </p>
        ))}
      </Card>
      <Card>
        <p className="text-sm font-semibold mb-1">公式サイト</p>
        {!site.page ? (
          <p className="text-sm text-gray-500">内容が取れていないため、判定していません。</p>
        ) : (
          <>
            <p className="text-sm">
              予約エンジン: {site.engines.length ? `${site.engines.map((e) => e.name).join("・")}（リンクからの推定）` : "判定できていない"}
            </p>
            <p className="text-sm">LINE公式アカウント: {site.line}</p>
            {site.improvements.length > 0 && <p className="text-sm mt-2">改善の候補</p>}
            <Reasons items={site.improvements} />
            <Reasons items={site.unknown.map((u) => `取れていない: ${u}`)} tone="text-gray-500" />
            <SourceNote of={site.page.provenance} />
          </>
        )}
      </Card>
      <Card>
        <p className="text-sm font-semibold mb-1">Googleビジネスプロフィールとの照合</p>
        {listing.checks.map((c) => (
          <div key={c.field} className="text-sm border-t border-gray-100 py-1 break-all">
            <Badge tone={c.result === "違う" ? STATUS.候補あり : c.result === "一致" ? STATUS.候補なし : STATUS.取れていない}>
              {c.result}
            </Badge>
            {c.field}
            <p className="text-xs text-gray-600">公式: {c.official || "取れていない"} ／ Google: {c.google || "取れていない"}</p>
          </div>
        ))}
        {listing.official && <p><SourceNote of={listing.official.provenance} label="公式" /></p>}
        {listing.google && <p><SourceNote of={listing.google.provenance} label="Google" /></p>}
      </Card>
    </div>
  );
}

const yen = (v: number | null) => (v === null ? "不明" : `${v.toLocaleString()}円`);

function PriceList({ rows, names }: { rows: PriceRow[]; names: Map<string, string> }) {
  return (
    <Paged
      items={rows}
      size={20}
      render={(r, i) => (
        <Card key={i}>
          <p className="text-xs text-gray-500">
            {r.base.stayDate} 泊 ・ {r.base.guests}名 ・ {r.base.meal} ・ {r.base.cancel}
          </p>
          {[r.base, r.other].map((p, n) => (
            <p key={n} className="text-sm flex flex-wrap items-center gap-2">
              <span>
                {names.get(p.facilityId) ?? p.facilityId}（{p.channel}）: {p.vacancy === "無" ? "満室" : yen(p.price)}
              </span>
              <SourceNote of={p.provenance} />
            </p>
          ))}
          <p className="text-sm font-medium">
            {r.difference === null
              ? `比べていません（${r.reason}）`
              : `差 ${r.difference > 0 ? "+" : ""}${r.difference.toLocaleString()}円`}
          </p>
        </Card>
      )}
    />
  );
}

export function PriceTab({ data, date }: TabProps) {
  const { facility, picker } = useFacility(data);
  if (!facility) return <NoFacility />;
  const names = new Map(data.facilities.map((f) => [f.id, f.name]));
  const rivalIds = data.competitors.filter((c) => c.facilityId === facility.id).map((c) => c.competitorId);
  const gaps = channelGaps(data.prices, facility.id, date);
  const rivals = competitorPrices(data.prices, facility.id, rivalIds, date);

  return (
    <div className="space-y-3">
      <div className="sm:max-w-md">{picker}</div>
      <p className="text-xs text-gray-500">
        宿泊日・人数・食事・取消条件がそろう記録だけを比べます。部屋の広さなどの違いは反映しません。
      </p>
      <h2 className="text-sm font-semibold text-gray-900">公式サイトと予約サイト</h2>
      {gaps.incomplete > 0 && <p className="text-xs text-amber-700">条件が足りない{gaps.incomplete}件は比べていません</p>}
      {gaps.unpaired > 0 && <p className="text-xs text-amber-700">比べる相手が無い{gaps.unpaired}件があります</p>}
      {gaps.rows.length === 0 && <Empty>比べられる料金が取れていません。</Empty>}
      <PriceList key={`g-${facility.id}`} rows={gaps.rows} names={names} />
      <h2 className="text-sm font-semibold text-gray-900">競合との比較</h2>
      {rivalIds.length === 0 && <Empty>競合施設の登録がありません。</Empty>}
      {rivalIds.length > 0 && rivals.rows.length === 0 && <Empty>同じ条件の料金が取れていません。</Empty>}
      {rivalIds.length > 0 && rivals.unpaired > 0 && (
        <p className="text-xs text-amber-700">比べる相手が無い{rivals.unpaired}件があります</p>
      )}
      <PriceList key={`r-${facility.id}`} rows={rivals.rows} names={names} />
    </div>
  );
}

function Judgements({ title, items }: { title: string; items: ReviewJudgement[] }) {
  return (
    <Card>
      <p className="text-sm font-semibold mb-1">{title}</p>
      {items.length === 0 && <p className="text-sm text-gray-500">取れていない</p>}
      {items.map((j) => (
        <div key={j.media} className="border-t border-gray-100 py-1">
          <p className="text-sm">
            <Badge tone={!j.judged ? STATUS.取れていない : j.flagged ? STATUS.候補あり : STATUS.候補なし}>
              {!j.judged ? "判定しない" : j.flagged ? "候補あり" : "候補なし"}
            </Badge>
            {j.media}
          </p>
          <p className="text-xs text-gray-700">{j.detail}</p>
          <SourceList items={j.records} />
        </div>
      ))}
    </Card>
  );
}

export function ReviewTab({ data, date }: TabProps) {
  const { facility, picker } = useFacility(data);
  if (!facility) return <NoFacility />;
  const found = complaints(data.reviewPoints, data.complaintProducts, facility.id, date);
  const services = new Map(data.services.map((s) => [s.id, s.name]));

  return (
    <div className="space-y-3">
      <div className="sm:max-w-md">{picker}</div>
      <p className="text-xs text-gray-500">
        基準日の前月までの3か月を、その前の3か月と比べます。それぞれ{MIN_REVIEWS}件未満なら判定しません。
      </p>
      <Judgements title="評点の悪化" items={scoreDecline(data.reviewStats, facility.id, date)} />
      <Judgements title="外国の方の口コミの増加" items={foreignIncrease(data.reviewStats, facility.id, date)} />
      <h2 className="text-sm font-semibold text-gray-900">不満と商材（直近6か月と当月）</h2>
      {found.length === 0 && <Empty>不満の要点の登録がありません（不満が無いという意味ではありません）。</Empty>}
      {found.map((c) => (
        <Card key={c.category}>
          <p className="text-sm font-semibold">{c.category} {complaintCount(c)}</p>
          <Reasons items={c.summaries} />
          {c.products.map((p) => (
            <p key={p.serviceId} className="text-sm">
              提案の候補: {services.get(p.serviceId) ?? p.serviceId}{p.note && `（${p.note}）`}
            </p>
          ))}
          {c.products.length === 0 && <p className="text-xs text-gray-500">対応する商材の登録がありません</p>}
          <SourceList items={c.records} />
        </Card>
      ))}
    </div>
  );
}

export function FitTab({ data, date }: TabProps) {
  const { facility, picker } = useFacility(data);
  if (!facility) return <NoFacility />;
  const site = siteFindings(siteChecksAt(data.siteChecks, facility.id, date), data.engineRules);
  const results = itFit({
    services: data.services, rules: data.fitRules, items: data.itItems, facilityId: facility.id,
    detectedEngines: site.engines.map((e) => e.name), date,
  });
  const items = data.itItems.filter((i) => i.facilityId === facility.id);

  return (
    <div className="space-y-3">
      <div className="sm:max-w-md">{picker}</div>
      <SourceList items={items} />
      {results.map((r) => (
        <Card key={r.service.id}>
          <p className="text-sm font-semibold">
            <Badge tone={FIT[r.result]}>{r.result}</Badge>
            {r.service.name}
          </p>
          <Reasons items={r.reasons} />
        </Card>
      ))}
    </div>
  );
}

const MAX_RUNS = 4;

interface LoadedRun {
  date: string;
  url: string;
  sections: OtaSection[] | null; // null は読めなかった
}

function OtaResults({ runs }: { runs: LoadedRun[] }) {
  const readable = runs.filter((r) => r.sections?.length);
  const latest = readable.at(-1);
  if (!latest) return <Empty>診断シートを読めませんでした。閲覧権限とURLを確認してください。</Empty>;
  const previous = readable.at(-2);
  const diff = previous ? compareOtaSheets(previous.sections!, latest.sections!) : null;

  return (
    <div className="space-y-3">
      <div className="overflow-x-auto bg-white rounded-xl border border-gray-200">
        <table className="w-full text-sm text-gray-900 whitespace-nowrap">
          <thead className="text-xs text-gray-500">
            <tr>
              <th className="px-3 py-2 text-left font-medium">媒体</th>
              {runs.map((r) => (
                <th key={r.url} className="px-3 py-2 text-left font-medium">
                  <ExternalLink href={r.url}>{r.date}</ExternalLink>
                </th>
              ))}
              <th className="px-3 py-2 text-left font-medium">自動の読み取り</th>
            </tr>
          </thead>
          <tbody>
            {latest.sections!.map((s) => (
              <tr key={s.media} className="border-t border-gray-100">
                <td className="px-3 py-2">{s.media}</td>
                {runs.map((r) => {
                  const section = r.sections?.find((x) => x.media === s.media);
                  const sum = section && summarize(section);
                  return (
                    <td key={r.url} className="px-3 py-2">
                      {sum && sum.average !== null
                        ? `平均${sum.average.toFixed(1)}（評価${sum.scored}・未${sum.unscored}）`
                        : "取れていない"}
                    </td>
                  );
                })}
                <td className="px-3 py-2">{readability(s.media)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-gray-500">
        「今は読み取れない」媒体の点は、手入力かどうかを診断シートで確かめてください。
      </p>
      <h2 className="text-sm font-semibold text-gray-900">前回より下がった項目</h2>
      {!diff && <Empty>比べる前回の診断がありません。</Empty>}
      {diff && (
        <>
          <p className="text-xs text-gray-600">
            {previous!.date} → {latest.date}
            {diff.lost > 0 && ` ・ 今回は点が取れていない項目が${diff.lost}件（下がったかは不明）`}
          </p>
          {diff.drops.length === 0 && <Empty>点がそろう項目では、下がったものはありません。</Empty>}
          <Paged
            items={diff.drops}
            render={(d) => (
              <Card key={`${d.media} ${d.category} ${d.label}`}>
                <p className="text-xs text-gray-500">{d.media} ・ {d.category}</p>
                <p className="text-sm">{d.label}</p>
                <p className="text-sm font-medium">{d.before} → {d.after}</p>
                {d.comment && <p className="text-xs text-gray-600">{d.comment}</p>}
              </Card>
            )}
          />
        </>
      )}
    </div>
  );
}

export function OtaTab({ data, date }: TabProps) {
  const { facility, picker } = useFacility(data);
  const { accessToken } = useGoogleAuth();
  const [result, setResult] = useState<{ key: string; runs: LoadedRun[] } | null>(null);
  const [loading, setLoading] = useState(false);
  if (!facility) return <NoFacility />;

  const targets = data.otaRuns
    .filter((r) => r.facilityId === facility.id && r.date <= date)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-MAX_RUNS);
  // 別のアカウントで読んだ結果を出さない
  const key = JSON.stringify([accessToken, targets]);

  const load = async () => {
    if (!accessToken) return;
    setLoading(true);
    const runs = await Promise.all(
      targets.map(async (t) => {
        const id = spreadsheetId(t.sheetUrl);
        const sections = id
          ? await fetchOtaRows(accessToken, id).then(parseOtaSheet).catch(() => null)
          : null;
        return { date: t.date, url: t.sheetUrl, sections };
      })
    );
    setResult({ key, runs });
    setLoading(false);
  };

  return (
    <div className="space-y-3">
      <div className="sm:max-w-md">{picker}</div>
      {targets.length === 0 ? (
        <Empty>この施設の診断の登録がありません。</Empty>
      ) : (
        <>
          <button
            onClick={load}
            disabled={loading}
            className="bg-indigo-600 text-white text-sm font-medium px-4 py-2 rounded-lg hover:bg-indigo-700 disabled:opacity-50"
          >
            {loading ? "読み込み中..." : `診断結果を読み込む（${targets.length}回分）`}
          </button>
          {result?.key === key && (
            <>
              {result.runs.some((r) => !r.sections?.length) && (
                <p className="text-sm text-red-700">
                  読めなかった診断: {result.runs.filter((r) => !r.sections?.length).map((r) => r.date).join("、")}
                </p>
              )}
              <OtaResults runs={result.runs} />
            </>
          )}
        </>
      )}
    </div>
  );
}
