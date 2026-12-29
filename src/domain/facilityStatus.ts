// 閉館・休館・再開（ADD-008）
import type { FacilityEvent } from "./types";

export type OperatingState = "営業中" | "休館中" | "閉館" | "不明";

export interface FacilityStatus {
  state: OperatingState;
  since: string;
  basis: FacilityEvent | null;
  planned: FacilityEvent[]; // 基準日より後の予定
}

const STATE_AFTER: Partial<Record<FacilityEvent["kind"], OperatingState>> = {
  閉館: "閉館",
  休館: "休館中",
  再開: "営業中",
  新規開業: "営業中",
};

export function statusAt(events: FacilityEvent[], facilityId: string, date: string): FacilityStatus {
  const own = events
    .filter((e) => e.facilityId === facilityId && STATE_AFTER[e.kind])
    .sort((a, b) => a.date.localeCompare(b.date));
  const past = own.filter((e) => e.date <= date);
  const basis = past[past.length - 1] ?? null;
  const planned = own.filter((e) => e.date > date);
  if (!basis) return { state: "不明", since: "", basis, planned };
  // 休館の終了予定日を過ぎても、再開の記録が無ければ営業中とはみなさない
  const overdue = basis.kind === "休館" && basis.endDate !== "" && basis.endDate < date;
  return { state: overdue ? "不明" : STATE_AFTER[basis.kind]!, since: basis.date, basis, planned };
}
