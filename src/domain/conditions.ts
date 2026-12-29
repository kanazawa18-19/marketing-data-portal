// 施設が条件に合うかを、理由つきで調べる（サービスの対応条件・補助金で共通）
import type { Conditions, Facility } from "./types";

export interface ConditionResult {
  matched: string[];
  unmatched: string[];
  unknown: string[];
}

export function checkConditions(facility: Facility, c: Conditions): ConditionResult {
  const r: ConditionResult = { matched: [], unmatched: [], unknown: [] };
  const list = (label: string, value: string, allowed: string[]) => {
    if (!allowed.length) return;
    if (!value) r.unknown.push(`${label}が不明（条件: ${allowed.join("・")}）`);
    else (allowed.includes(value) ? r.matched : r.unmatched).push(`${label}が${value}（条件: ${allowed.join("・")}）`);
  };
  list("地域", facility.prefecture, c.prefectures);
  list("施設タイプ", facility.type, c.types);

  if (c.minRooms !== null || c.maxRooms !== null) {
    const range = `${c.minRooms ?? ""}〜${c.maxRooms ?? ""}室`;
    if (facility.rooms === null) r.unknown.push(`客室数が不明（条件: ${range}）`);
    else {
      const ok =
        (c.minRooms === null || facility.rooms >= c.minRooms) &&
        (c.maxRooms === null || facility.rooms <= c.maxRooms);
      (ok ? r.matched : r.unmatched).push(`客室数が${facility.rooms}室（条件: ${range}）`);
    }
  }
  return r;
}
