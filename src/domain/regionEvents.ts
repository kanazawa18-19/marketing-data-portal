// 地域の催し・交通の変化（ADD-006）
import { addDays } from "./dates";
import { revisedBy } from "./records";
import type { RegionEvent } from "./types";

/** 基準日に開催中か、指定日数以内に始まるもの。終了日が空なら開始日のみの予定とみなす */
export function upcomingEvents(events: RegionEvent[], date: string, days: number, prefecture = ""): RegionEvent[] {
  const until = addDays(date, days);
  return revisedBy(events, (e) => [e.prefecture, e.name, e.start], date)
    .filter((e) => (!prefecture || e.prefecture === prefecture) && (e.end || e.start) >= date && e.start <= until)
    .sort((a, b) => a.start.localeCompare(b.start));
}
