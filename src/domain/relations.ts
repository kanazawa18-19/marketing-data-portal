// 法人・ブランド・所有者・運営受託を、役割と有効期間で引く（ADD-009）
import { isWithin } from "./dates";
import type { Organization, Relation, Role } from "./types";

export function relationsAt(relations: Relation[], facilityId: string, date: string): Relation[] {
  return relations.filter((r) => r.facilityId === facilityId && isWithin(date, r.start, r.end));
}

/** ある日付の時点の組織名。台帳に無い組織番号は番号のまま返す */
export function orgNamesAt(
  relations: Relation[],
  organizations: Organization[],
  facilityId: string,
  role: Role,
  date: string
): string[] {
  const names = new Map(organizations.map((o) => [o.id, o.name]));
  const found = relationsAt(relations, facilityId, date)
    .filter((r) => r.role === role)
    .map((r) => names.get(r.orgId) || r.orgId);
  return Array.from(new Set(found));
}
