// 求人から見る人手不足の手がかり（ADD-001）。求人の記録が無い施設は「不足なし」ではなく対象外
import { addDays, daysBetween, isWithin } from "./dates";
import { revisedBy } from "./records";
import type { JobPosting } from "./types";

export const LONG_RUNNING_DAYS = 60;
export const REPEAT_WINDOW_DAYS = 180;

export interface HiringSignal {
  facilityId: string;
  openCount: number;
  reasons: string[];
  postings: JobPosting[];
}

export function hiringSignals(jobs: JobPosting[], date: string): HiringSignal[] {
  const windowStart = addDays(date, -REPEAT_WINDOW_DAYS);
  const byFacility = new Map<string, JobPosting[]>();
  for (const j of revisedBy(jobs, (x) => [x.facilityId, x.job, x.start], date)) {
    // 開始日が無い求人は時期が分からないので数えない
    if (!j.start || j.start > date || (j.end && j.end < windowStart)) continue;
    byFacility.set(j.facilityId, [...(byFacility.get(j.facilityId) ?? []), j]);
  }

  const signals: HiringSignal[] = [];
  for (const [facilityId, postings] of byFacility) {
    const open = postings.filter((j) => isWithin(date, j.start, j.end));
    const reasons: string[] = [];
    if (open.length) {
      reasons.push(`掲載中の求人が${open.length}件（${Array.from(new Set(open.map((j) => j.job || "職種不明"))).join("・")}）`);
    }
    for (const j of open) {
      const days = daysBetween(j.start, date);
      if (days >= LONG_RUNNING_DAYS) reasons.push(`${j.job || "職種不明"}を${days}日間掲載中`);
    }
    const counts = new Map<string, number>();
    for (const j of postings) if (j.job) counts.set(j.job, (counts.get(j.job) ?? 0) + 1);
    for (const [job, n] of counts) {
      if (n >= 2) reasons.push(`${job}の掲載が${REPEAT_WINDOW_DAYS}日以内に${n}回`);
    }
    if (reasons.length) signals.push({ facilityId, openCount: open.length, reasons, postings });
  }
  return signals.sort((a, b) => b.reasons.length - a.reasons.length || b.openCount - a.openCount);
}
