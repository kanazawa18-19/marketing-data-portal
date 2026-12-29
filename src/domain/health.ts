// 施設の健康診断（ADD-012）。各診断をまとめ、取れていない項目を「問題なし」にしない
import { itFit } from "./itFit";
import { compareListings } from "./listing";
import { channelGaps, competitorPrices } from "./price";
import type { Sourced } from "./provenance";
import { complaintCount, complaints, foreignIncrease, scoreDecline, type ReviewJudgement } from "./reviews";
import { entryProblem, entryState, siteChecksAt, siteFindings } from "./site";
import type { PortalData } from "./types";

export type HealthStatus = "候補あり" | "候補なし" | "一部取れていない" | "取れていない" | "参考";

export interface HealthItem {
  label: string;
  tab: string; // くわしく見るタブ
  status: HealthStatus;
  details: string[];
  records: Sourced[];
}

/** 候補が無くても、確かめられていない部分があれば「候補なし」にしない */
function judged(found: number, checked: number, missing: number): HealthStatus {
  if (found) return "候補あり";
  if (!checked) return "取れていない";
  return missing ? "一部取れていない" : "候補なし";
}

function reviewItem(label: string, list: ReviewJudgement[]): HealthItem {
  return {
    label,
    tab: "reviews",
    status: judged(list.filter((j) => j.flagged).length, list.filter((j) => j.judged).length, list.filter((j) => !j.judged).length),
    details: list.map((j) => `${j.media}: ${j.detail}`),
    records: list.flatMap((j) => j.records),
  };
}

export function healthCheck(data: PortalData, facilityId: string, date: string): HealthItem[] {
  const checks = siteChecksAt(data.siteChecks, facilityId, date);
  const site = siteFindings(checks, data.engineRules);
  const sitePage = site.page ? [site.page] : [];

  const entries = checks.map((c) => ({ check: c, state: entryState(c.result) }));
  const broken = entries.filter((e) => entryProblem(e.state));
  const unsure = entries.filter((e) => e.state === "確かめられない");

  const listing = compareListings(data.listings, facilityId, date);
  const differs = listing.checks.filter((c) => c.result === "違う");
  const unmatched = listing.checks.filter((c) => c.result === "取れていない");

  const gaps = channelGaps(data.prices, facilityId, date);
  const compared = gaps.rows.filter((r) => r.difference !== null);
  const cheaper = compared.filter((r) => r.difference! < 0);
  const rivalIds = data.competitors.filter((c) => c.facilityId === facilityId).map((c) => c.competitorId);
  const rivals = competitorPrices(data.prices, facilityId, rivalIds, date).rows.filter((r) => r.difference !== null);

  const fits = itFit({
    services: data.services, rules: data.fitRules, items: data.itItems, facilityId,
    detectedEngines: site.engines.map((e) => e.name), date,
  });
  const found = complaints(data.reviewPoints, data.complaintProducts, facilityId, date);
  const runs = data.otaRuns.filter((r) => r.facilityId === facilityId && r.date <= date);
  const latestRun = runs.map((r) => r.date).sort().at(-1);

  return [
    {
      label: "予約の入口の障害", tab: "site",
      status: judged(broken.length, entries.length - unsure.length, unsure.length),
      details: entries.map((e) => `${e.check.kind}: ${e.state}`),
      records: checks,
    },
    {
      label: "公式サイトの改善", tab: "site",
      status: judged(site.improvements.length, site.page ? 1 : 0, site.unknown.length),
      details: [...site.improvements, ...site.unknown.map((u) => `取れていない: ${u}`)],
      records: sitePage,
    },
    {
      label: "予約エンジン", tab: "site",
      status: site.engines.length ? "参考" : "取れていない",
      details: site.engines.length ? site.engines.map((e) => `${e.name}（推定）`) : ["判定できていない"],
      records: sitePage,
    },
    {
      label: "LINE公式アカウント", tab: "site",
      status: site.line === "取れていない" ? "取れていない" : site.line === "リンクあり" ? "参考" : "候補あり",
      details: [site.line === "取れていない" ? "取れていない" : site.line],
      records: sitePage,
    },
    {
      label: "Google掲載との食い違い", tab: "site",
      status: judged(differs.length, listing.checks.length - unmatched.length, unmatched.length),
      details: listing.checks.map((c) => `${c.field}: ${c.result}`),
      records: [listing.official, listing.google].filter((l) => l !== null),
    },
    {
      label: "公式より安い予約サイト", tab: "price",
      status: judged(cheaper.length, compared.length, gaps.incomplete + gaps.unpaired + gaps.rows.length - compared.length),
      details: compared.length ? [`比べた${compared.length}件のうち、公式より安い掲載が${cheaper.length}件`] : ["比べられる料金がない"],
      records: compared.flatMap((r) => [r.base, r.other]),
    },
    {
      label: "競合との料金", tab: "price",
      status: rivals.length ? "参考" : "取れていない",
      details: rivals.length
        ? [`比べた${rivals.length}件のうち、競合が安いもの${rivals.filter((r) => r.difference! < 0).length}件`]
        : ["比べられる料金がない"],
      records: rivals.flatMap((r) => [r.base, r.other]),
    },
    reviewItem("口コミ評点の悪化", scoreDecline(data.reviewStats, facilityId, date)),
    reviewItem("外国語の口コミの増加", foreignIncrease(data.reviewStats, facilityId, date)),
    {
      label: "口コミの不満", tab: "reviews",
      status: found.length ? "候補あり" : "取れていない",
      details: found.map((c) => `${c.category} ${complaintCount(c)}`),
      records: found.flatMap((c) => c.records),
    },
    {
      label: "商材との相性", tab: "fit",
      status: fits.some((f) => f.result !== "分からない") ? "参考" : "取れていない",
      details: fits.map((f) => `${f.service.name}: ${f.result}`),
      records: data.itItems.filter((i) => i.facilityId === facilityId),
    },
    {
      label: "OTA診断", tab: "ota",
      status: latestRun ? "参考" : "取れていない",
      details: latestRun ? [`診断${runs.length}回分（最新 ${latestRun}）`] : ["診断の登録がない"],
      records: [],
    },
  ];
}
