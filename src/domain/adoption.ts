import type { Adoption, AdoptionState } from "./types";

/** ある日付の時点で使う行。開始日が同じ・空欄なら、取得日が新しい行、次に後から足した（下の）行 */
export function adoptionRecordAt(
  adoptions: Adoption[],
  facilityId: string,
  serviceId: string,
  date: string
): Adoption | null {
  return adoptions
    .filter((a) => a.facilityId === facilityId && a.serviceId === serviceId && (!a.start || a.start <= date))
    .reverse()
    .sort((a, b) => b.start.localeCompare(a.start) || b.provenance.fetchedOn.localeCompare(a.provenance.fetchedOn))[0] ?? null;
}

/** ある日付の時点の導入状況。行が無ければ null（未導入ではなく「不明」） */
export function adoptionAt(
  adoptions: Adoption[],
  facilityId: string,
  serviceId: string,
  date: string
): AdoptionState | null {
  const latest = adoptionRecordAt(adoptions, facilityId, serviceId, date);
  if (!latest) return null;
  if (latest.end && latest.end < date) return latest.state === "導入中" ? "解約" : null;
  return latest.state;
}
