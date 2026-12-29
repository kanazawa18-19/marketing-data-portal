// 何度も記録するシートで、基準日の時点の最新だけを使うための共通処理
import type { Sourced } from "./provenance";

/** 同じ鍵の中で取得日がいちばん新しい1件。基準日より後に取った記録は使わない */
export function latestBy<T extends Sourced>(items: T[], key: (item: T) => unknown[], date: string): T[] {
  const latest = new Map<string, T>();
  for (const item of items) {
    const fetched = item.provenance.fetchedOn;
    if (fetched > date) continue;
    const k = JSON.stringify(key(item));
    const current = latest.get(k);
    if (!current || fetched >= current.provenance.fetchedOn) latest.set(k, item);
  }
  return Array.from(latest.values());
}
