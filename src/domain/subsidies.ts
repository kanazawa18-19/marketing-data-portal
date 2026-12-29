// 補助金の締切と、対象になりうる施設・案件（ADD-002）。対象と断定はしない
import { checkConditions, type ConditionResult } from "./conditions";
import { daysBetween } from "./dates";
import { statusAt } from "./facilityStatus";
import { revisedBy } from "./records";
import type { Deal, Facility, FacilityEvent, Subsidy } from "./types";

export interface SubsidyCandidate {
  facility: Facility;
  check: ConditionResult;
  deals: Deal[];
}

export interface SubsidyView {
  subsidy: Subsidy;
  daysLeft: number | null; // null は締切不明
  candidates: SubsidyCandidate[];
}

export function subsidyViews(input: {
  subsidies: Subsidy[];
  facilities: Facility[];
  facilityEvents: FacilityEvent[];
  deals: Deal[];
  date: string;
}): SubsidyView[] {
  const { date } = input;
  const open = input.facilities.filter((f) => statusAt(input.facilityEvents, f.id, date).state !== "閉館");

  return revisedBy(input.subsidies, (s) => [s.id], date)
    .filter((s) => !s.deadline || s.deadline >= date)
    .map((subsidy) => {
      const candidates = open
        .map((facility) => ({
          facility,
          check: checkConditions(facility, subsidy.conditions),
          deals: input.deals.filter((d) => d.facilityId === facility.id && subsidy.serviceIds.includes(d.serviceId)),
        }))
        // 条件が1つも登録されていない補助金では、案件のある施設だけを候補にする（理由の無い候補を出さない）
        .filter((c) => !c.check.unmatched.length && (c.check.matched.length > 0 || c.deals.length > 0))
        .sort(
          (a, b) =>
            b.deals.length - a.deals.length ||
            a.check.unknown.length - b.check.unknown.length ||
            b.check.matched.length - a.check.matched.length
        );
      return { subsidy, daysLeft: subsidy.deadline ? daysBetween(date, subsidy.deadline) : null, candidates };
    })
    .sort((a, b) => (a.daysLeft ?? Infinity) - (b.daysLeft ?? Infinity));
}
