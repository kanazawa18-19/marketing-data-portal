// 提案の材料（ADD-075/086/088/089）
import { daysBetween } from "./dates";
import { yearOverYear } from "./marketTrend";
import { upcomingEvents } from "./regionEvents";
import { compareFacilities } from "./similarity";
import type { PortalData, ProposalFigure } from "./types";

/** 社外に出してよいのは、いちばん新しい確認が「公開可」の事例だけ */
export function isPublicCase(data: PortalData, caseId: string, date: string): boolean {
  const own = data.casePublications.filter((p) => p.caseId === caseId);
  // 確認日の無い「不可」は前後が分からないので、公開しない側に倒す
  if (own.some((p) => !p.publicOk && !p.checkedOn)) return false;
  const latest = own.map((p) => p.checkedOn).sort().at(-1);
  if (!latest || latest > date) return false;
  return own.every((p) => p.checkedOn !== latest || p.publicOk);
}

/** 似た受注事例（ADD-075） */
export function similarCases(data: PortalData, facilityId: string, serviceId: string, date: string) {
  const target = data.facilities.find((f) => f.id === facilityId);
  if (!target) return [];
  return data.cases
    .filter((c) => c.facilityId !== facilityId && (!serviceId || c.serviceId === serviceId))
    .flatMap((caseStudy) => {
      const base = data.facilities.find((f) => f.id === caseStudy.facilityId);
      if (!base) return [];
      const similarity = compareFacilities(target, base);
      return similarity.same.length
        ? [{ caseStudy, facility: base, similarity, isPublic: isPublicCase(data, caseStudy.id, date) }]
        : [];
    })
    .sort((a, b) => b.similarity.same.length - a.similarity.same.length);
}

export const COMPARISON_VALID_DAYS = 180;
export const FIGURE_VALID_DAYS = 365;

/** 競合との比較表（ADD-086）。出典と確認日の無い行は表に出さない */
export function comparisonTable(data: PortalData, serviceId: string, date: string) {
  const own = data.comparisons.filter((c) => c.serviceId === serviceId);
  const rows = own
    .filter((c) => c.provenance.sourceUrl && c.provenance.fetchedOn)
    .map((c) => ({ ...c, stale: daysBetween(c.provenance.fetchedOn, date) > COMPARISON_VALID_DAYS }));
  return { rows, hidden: own.length - rows.length };
}

/** 提案に載せる数字の点検（ADD-089） */
export function figureProblems(figure: ProposalFigure, date: string): string[] {
  const { sourceUrl, fetchedOn, confidence } = figure.provenance;
  const problems: string[] = [];
  if (!sourceUrl) problems.push("出典URLがない");
  if (!fetchedOn) problems.push("取得日がない");
  if (figure.expiresOn) {
    if (figure.expiresOn < date) problems.push(`有効期限切れ（${figure.expiresOn}）`);
  } else if (fetchedOn && daysBetween(fetchedOn, date) > FIGURE_VALID_DAYS) {
    problems.push(`取得から${FIGURE_VALID_DAYS}日を超えている`);
  }
  if (confidence === "不明") problems.push("確度が不明");
  return problems;
}

/** 施設向けの市場レポート（ADD-088）。社内の情報を引数に取らず、出典のあるものだけを出す */
export function marketReport(data: PortalData, facilityId: string, date: string, minSample = 30) {
  const facility = data.facilities.find((f) => f.id === facilityId);
  if (!facility) return null;
  const areas = [facility.prefecture, facility.city].filter(Boolean);
  const sourced = (x: { provenance: { sourceUrl: string; fetchedOn: string } }) =>
    Boolean(x.provenance.sourceUrl && x.provenance.fetchedOn);
  const points = data.market.filter((p) => areas.includes(p.area) && p.month <= date.slice(0, 7) && sourced(p));

  // 公開事例は、同じ市区町村・都道府県・施設タイプの順に近いものから並べる
  const closeness = (facilityId: string) => {
    const f = data.facilities.find((x) => x.id === facilityId);
    if (!f) return 0;
    const samePrefecture = f.prefecture !== "" && f.prefecture === facility.prefecture;
    return (
      (samePrefecture && f.city !== "" && f.city === facility.city ? 4 : 0) +
      (samePrefecture ? 3 : 0) +
      (f.type !== "" && f.type === facility.type ? 2 : 0)
    );
  };

  return {
    name: facility.name,
    area: `${facility.prefecture}${facility.city}`,
    trends: yearOverYear(points, minSample, date).filter((t) => t.change !== null),
    events: facility.prefecture
      ? upcomingEvents(data.regionEvents.filter(sourced), date, 180, facility.prefecture)
      : [],
    cases: data.cases
      .filter((c) => c.url && isPublicCase(data, c.id, date))
      .sort((a, b) => closeness(b.facilityId) - closeness(a.facilityId)),
  };
}
