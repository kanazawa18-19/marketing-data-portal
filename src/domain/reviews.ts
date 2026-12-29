// 口コミの変化（ADD-017/018）と不満に対応する商材（ADD-024）。件数が少ないときは判定しない
import { latestBy } from "./records";
import type { ComplaintProduct, ReviewPoint, ReviewStat } from "./types";

export const MIN_REVIEWS = 20;
export const SCORE_DROP = 0.2;
export const FOREIGN_RISE = 0.05; // 割合で5ポイント

export function addMonths(month: string, n: number): string {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7);
}

/** 基準日の前月までの3か月と、その前の3か月。途中の月は件数がそろわないので使わない */
export function periods(date: string) {
  const last = addMonths(date.slice(0, 7), -1);
  return {
    recent: [-2, -1, 0].map((n) => addMonths(last, n)),
    previous: [-5, -4, -3].map((n) => addMonths(last, n)),
  };
}

export interface ReviewJudgement {
  media: string;
  judged: boolean;
  flagged: boolean;
  detail: string;
  records: ReviewStat[];
}

function judge(
  stats: ReviewStat[],
  facilityId: string,
  date: string,
  field: "score" | "foreign",
  min: number,
  compare: (recent: ReviewStat[], previous: ReviewStat[]) => { flagged: boolean; detail: string }
): ReviewJudgement[] {
  const own = latestBy(stats.filter((s) => s.facilityId === facilityId), (s) => [s.media, s.month], date);
  const { recent, previous } = periods(date);
  return Array.from(new Set(own.map((s) => s.media))).map((media) => {
    const pick = (months: string[]) =>
      own.filter((s) => s.media === media && months.includes(s.month) && s.count !== null && s[field] !== null);
    const [now, before] = [pick(recent), pick(previous)];
    const total = (list: ReviewStat[]) => list.reduce((n, s) => n + s.count!, 0);
    const records = [...before, ...now];
    if (now.length < 3 || before.length < 3) {
      return { media, records, judged: false, flagged: false, detail: "直近と前の3か月の記録がそろっていないため判定しない" };
    }
    if (total(now) < min || total(before) < min) {
      return {
        media, records, judged: false, flagged: false,
        detail: `件数が少ないため判定しない（直近${total(now)}件・前${total(before)}件、必要${min}件）`,
      };
    }
    return { media, records, judged: true, ...compare(now, before) };
  });
}

/** 評点の悪化（ADD-017）。評点の付け方は媒体で違うので、媒体ごとに比べる */
export function scoreDecline(stats: ReviewStat[], facilityId: string, date: string, min = MIN_REVIEWS) {
  return judge(stats, facilityId, date, "score", min, (now, before) => {
    const average = (list: ReviewStat[]) =>
      list.reduce((n, s) => n + s.score! * s.count!, 0) / list.reduce((n, s) => n + s.count!, 0);
    const [a, b] = [average(before), average(now)];
    return { flagged: a - b >= SCORE_DROP - 1e-9, detail: `平均点 ${a.toFixed(2)} → ${b.toFixed(2)}` };
  });
}

/** 外国の方の口コミの増加（ADD-018） */
export function foreignIncrease(stats: ReviewStat[], facilityId: string, date: string, min = MIN_REVIEWS) {
  return judge(stats, facilityId, date, "foreign", min, (now, before) => {
    const sum = (list: ReviewStat[], k: "foreign" | "count") => list.reduce((n, s) => n + s[k]!, 0);
    const a = sum(before, "foreign") / sum(before, "count");
    const b = sum(now, "foreign") / sum(now, "count");
    return {
      flagged: sum(now, "foreign") > sum(before, "foreign") && b - a >= FOREIGN_RISE - 1e-9,
      detail: `外国語の口コミ ${sum(before, "foreign")}件（${Math.round(a * 100)}%） → ${sum(now, "foreign")}件（${Math.round(b * 100)}%）`,
    };
  });
}

export interface Complaint {
  category: string;
  count: number; // 件数が分かる記録の合計
  unknownCount: number; // 件数が不明の記録の数
  summaries: string[];
  products: ComplaintProduct[];
  records: ReviewPoint[];
}

/** 直近6か月の不満を分類ごとに数え、対応表の商材を並べる（ADD-024） */
export function complaints(
  points: ReviewPoint[],
  products: ComplaintProduct[],
  facilityId: string,
  date: string
): Complaint[] {
  const { recent, previous } = periods(date);
  const months = new Set([...previous, ...recent, date.slice(0, 7)]);
  const own = latestBy(
    points.filter((p) => p.facilityId === facilityId && months.has(p.month)),
    (p) => [p.month, p.category, p.summary],
    date
  );
  return Array.from(new Set(own.map((p) => p.category)), (category) => {
    const records = own.filter((p) => p.category === category);
    return {
      category,
      records,
      count: records.reduce((n, p) => n + (p.count ?? 0), 0),
      unknownCount: records.filter((p) => p.count === null).length,
      summaries: Array.from(new Set(records.map((p) => p.summary).filter(Boolean))).slice(0, 5),
      products: products.filter((x) => x.category === category),
    };
  }).sort((a, b) => b.count - a.count);
}

/** 件数不明を0件と書かない */
export function complaintCount(c: Complaint): string {
  if (!c.unknownCount) return `${c.count}件`;
  return c.unknownCount === c.records.length ? "件数不明" : `${c.count}件以上（件数不明の記録あり）`;
}
