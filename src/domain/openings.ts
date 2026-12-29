// 新規開業・改装・ブランド変更を、開業日からの逆算で並べる（ADD-010）
import { addDays, daysBetween } from "./dates";
import { currentEvents } from "./facilityStatus";
import type { FacilityEvent, Service } from "./types";

export interface Milestone {
  service: Service;
  proposeBy: string;
  daysLeft: number; // 負なら提案の目安日を過ぎている
}

export interface Opening {
  event: FacilityEvent;
  daysLeft: number;
  milestones: Milestone[];
}

export function upcomingOpenings(events: FacilityEvent[], services: Service[], date: string): Opening[] {
  return currentEvents(events, date)
    .filter((e) => (e.kind === "新規開業" || e.kind === "改装" || e.kind === "ブランド変更") && e.date >= date)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((event) => ({
      event,
      daysLeft: daysBetween(date, event.date),
      milestones: services
        .filter((s) => s.leadDays !== null)
        .map((service) => {
          const proposeBy = addDays(event.date, -service.leadDays!);
          return { service, proposeBy, daysLeft: daysBetween(date, proposeBy) };
        })
        .sort((a, b) => a.proposeBy.localeCompare(b.proposeBy)),
    }));
}
