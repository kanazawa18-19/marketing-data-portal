import type { Adoption, AdoptionState } from "./types";

/** ある日付の時点の導入状況。行が無ければ null（未導入ではなく「不明」） */
export function adoptionAt(
  adoptions: Adoption[],
  facilityId: string,
  serviceId: string,
  date: string
): AdoptionState | null {
  const latest = adoptions
    .filter((a) => a.facilityId === facilityId && a.serviceId === serviceId && (!a.start || a.start <= date))
    .sort((a, b) => b.start.localeCompare(a.start))[0];
  if (!latest) return null;
  if (latest.end && latest.end < date) return latest.state === "導入中" ? "解約" : null;
  return latest.state;
}
