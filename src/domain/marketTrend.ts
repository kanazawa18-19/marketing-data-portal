// 市場の変化（ADD-004）。地域の集計値の前年同月比で、個別の施設の実績ではない
import { latestBy } from "./records";
import type { MarketPoint } from "./types";

export interface Trend {
  metric: string;
  areaKind: string;
  area: string;
  current: MarketPoint;
  previous: MarketPoint | null;
  change: number | null; // 0.1 = +10%
  excluded: string[]; // 比べない理由。空でなければ change は null
}

export function yearOverYear(points: MarketPoint[], minSample: number, date: string): Trend[] {
  const series = new Map<string, MarketPoint[]>();
  // 取り直した月は新しい値を使う。基準日より後に取った値は使わない
  // 当月は途中の数字なので、基準日の前の月までを比べる
  const completed = points.filter((p) => p.month < date.slice(0, 7));
  for (const p of latestBy(completed, (p) => [p.metric, p.areaKind, p.area, p.month], date)) {
    const key = JSON.stringify([p.metric, p.areaKind, p.area]);
    series.set(key, [...(series.get(key) ?? []), p]);
  }

  return Array.from(series.values(), (list) => {
    const current = list.reduce((a, b) => (b.month > a.month ? b : a));
    const [y, m] = current.month.split("-");
    const previous = list.find((p) => p.month === `${Number(y) - 1}-${m}`) ?? null;

    const excluded: string[] = [];
    if (!previous) excluded.push("前年同月のデータなし");
    for (const [label, p] of [["今回", current], ["前年", previous]] as const) {
      if (!p) continue;
      if (p.value === null) excluded.push(`${label}の値なし`);
      if (p.sample === null) excluded.push(`${label}の母数が不明`);
      else if (p.sample < minSample) excluded.push(`${label}の母数が${p.sample}（${minSample}未満）`);
    }
    if (previous?.value === 0) excluded.push("前年が0のため比率を出せない");
    if (previous && previous.unit !== current.unit) excluded.push("単位が違う");

    const change = excluded.length ? null : (current.value! - previous!.value!) / Math.abs(previous!.value!);
    return { metric: current.metric, areaKind: current.areaKind, area: current.area, current, previous, change, excluded };
  }).sort((a, b) => {
    if (a.change === null || b.change === null) return Number(a.change === null) - Number(b.change === null);
    return Math.abs(b.change) - Math.abs(a.change);
  });
}
