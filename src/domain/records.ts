// 何度も記録するシートで、基準日の時点の最新だけを使うための共通処理
import type { Sourced } from "./provenance";

/** 同じ鍵の中で取得日がいちばん新しい1件。基準日より後に取った記録は使わない */
export function latestBy<T extends Sourced>(items: T[], key: (item: T) => unknown[], date: string): T[] {
  const latest = new Map<string, T>();
  for (const item of items) {
    const fetched = item.provenance.fetchedOn;
    // 取得日が分からない記録は、基準日の時点のものと言えないので使わない
    if (!fetched || fetched > date) continue;
    const k = JSON.stringify(key(item));
    const current = latest.get(k);
    if (!current || fetched >= current.provenance.fetchedOn) latest.set(k, item);
  }
  return Array.from(latest.values());
}

/**
 * 同じ出来事の訂正・更新は、基準日以前に取った新しい行を使う。
 * latestBy と違い、取得日が空や基準日より後の行しか無いものも消さない
 */
export function revisedBy<T extends Sourced>(items: T[], key: (item: T) => unknown[], date: string): T[] {
  const latest = new Map<string, T>();
  for (const item of items) {
    const k = JSON.stringify(key(item));
    const current = latest.get(k)?.provenance.fetchedOn;
    const fetched = item.provenance.fetchedOn;
    if (current === undefined || (fetched <= date && (current > date || fetched >= current))) latest.set(k, item);
  }
  return Array.from(latest.values());
}

/** 「不明」「未確認」と書かれた値は、空欄と同じに扱う */
export const isUnknown = (value: string) => ["", "不明", "未確認"].includes(value.trim());
