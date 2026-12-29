// 契約後の効果の検証（ADD-108/109/116）。前年の同じ月と比べ、地域全体の伸びは分けて示す
import { latestBy } from "./records";
import { addMonths } from "./reviews";
import type { Facility, Goal, MarketPoint, PortalData } from "./types";

export const MIN_REGION_SAMPLE = 30;

export interface EffectRow {
  goal: Goal;
  actual: number | null;
  unit: string;
  pending: boolean; // 基準日の月はまだ集計中
  achieved: boolean | null; // null は判定できない
  lastYear: number | null;
  change: number | null; // 前年同月比（0.1 = +10%）
  regionChange: number | null;
  gap: number | null; // change - regionChange
}

const rate = (now: number | null, before: number | null) =>
  now === null || before === null || before === 0 ? null : (now - before) / Math.abs(before);

function regionRate(market: MarketPoint[], metric: string, area: string, month: string, date: string): number | null {
  const latest = latestBy(market, (p) => [p.metric, p.areaKind, p.area, p.month], date);
  const find = (m: string) =>
    latest.find(
      (p) => p.metric === metric && p.area === area && p.month === m && (p.sample ?? 0) >= MIN_REGION_SAMPLE
    );
  const now = find(month);
  const before = find(addMonths(month, -12));
  return now && before && now.unit === before.unit ? rate(now.value, before.value) : null;
}

export function effectRows(data: PortalData, facility: Facility, date: string): EffectRow[] {
  const actuals = latestBy(data.actuals.filter((a) => a.facilityId === facility.id), (a) => [a.metric, a.month], date);
  return data.goals
    .filter((g) => g.facilityId === facility.id && g.month <= date.slice(0, 7))
    .sort((a, b) => a.metric.localeCompare(b.metric) || a.month.localeCompare(b.month))
    .map((goal) => {
      const find = (month: string) => actuals.find((a) => a.metric === goal.metric && a.month === month);
      const now = find(goal.month);
      const before = find(addMonths(goal.month, -12));
      const actual = now?.value ?? null;
      const lastYear = before && now && before.unit === now.unit ? before.value : null;
      // 途中の月は、達成の判定も前年との比較もしない
      const pending = goal.month >= date.slice(0, 7);
      const change = pending ? null : rate(actual, lastYear);
      const regionChange = !pending && facility.prefecture
        ? regionRate(data.market, goal.metric, facility.prefecture, goal.month, date)
        : null;
      return {
        goal,
        actual,
        unit: now?.unit ?? "",
        pending,
        achieved:
          pending || actual === null || goal.target === null
            ? null
            : goal.direction === "以上" ? actual >= goal.target : actual <= goal.target,
        lastYear,
        change,
        regionChange,
        gap: change === null || regionChange === null ? null : change - regionChange,
      };
    });
}

/** 指標ごとの、直近の月から続けて達成した月数（ADD-109）。月が飛べば数え直す */
export function achievedStreaks(rows: EffectRow[]) {
  return Array.from(new Set(rows.map((r) => r.goal.metric)), (metric) => {
    const list = rows.filter((r) => r.goal.metric === metric && !r.pending && r.actual !== null).reverse();
    let months = 0;
    for (const r of list) {
      if (!r.achieved || r.goal.month !== addMonths(list[0].goal.month, -months)) break;
      months += 1;
    }
    return { metric, months, latest: list[0]?.goal.month ?? "" };
  });
}

/** 事例の候補（ADD-116）。目標を達成し、前年同月比が地域を上回るもの。良い向きが「以下」は差の向きを逆に見る */
export function caseCandidates(data: PortalData, date: string) {
  let noRegion = 0;
  const candidates = data.facilities.flatMap((facility) => {
    const latest = new Map<string, EffectRow>();
    for (const r of effectRows(data, facility, date)) {
      if (!r.pending && r.actual !== null) latest.set(r.goal.metric, r);
    }
    return Array.from(latest.values()).flatMap((row) => {
      if (!row.achieved) return [];
      if (row.gap === null) { noRegion += 1; return []; }
      const better = row.goal.direction === "以上" ? row.gap > 0 : row.gap < 0;
      return better ? [{ facility, row }] : [];
    });
  });
  return { candidates, noRegion };
}
