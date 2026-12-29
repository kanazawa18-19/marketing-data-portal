// 出典・取得日・確からしさ（ADD-164）

export type Confidence = "確認済み" | "推定" | "不明";

export interface Provenance {
  sourceUrl: string; // http(s) 以外は空にする
  fetchedOn: string; // YYYY-MM-DD。分からなければ空
  confidence: Confidence;
}

export interface Sourced {
  provenance: Provenance;
}

/** シートの値をそのままリンクにしないため、http(s) だけを通す */
export function safeUrl(value: string): string {
  const v = value.trim();
  return /^https?:\/\/[^\s]+$/i.test(v) ? v : "";
}

const INTERNAL_HOSTS = [
  "docs.google.com", "drive.google.com", "sheets.google.com", "script.google.com", "notion.so", "notion.site",
  "slack.com", "backlog.com", "backlog.jp", "cybozu.com", "zoho.com", "zoho.jp",
];

/** 社内の人しか開けない（開かせたくない）URL。社外に渡す紙には載せない */
export function isInternalUrl(value: string): boolean {
  try {
    const host = new URL(value).hostname.toLowerCase();
    return INTERNAL_HOSTS.some((h) => host === h || host.endsWith(`.${h}`));
  } catch {
    return false;
  }
}

export function makeProvenance(sourceUrl: string, fetchedOn: string, confidence: string): Provenance {
  const url = safeUrl(sourceUrl);
  const c = confidence.trim();
  let level: Confidence = c === "確認済み" || c === "推定" ? c : "不明";
  // 出典か取得日が無いものは「確認済み」と名乗らせない
  if (level === "確認済み" && (!url || !fetchedOn)) level = "不明";
  return { sourceUrl: url, fetchedOn, confidence: level };
}

const RANK: Record<Confidence, number> = { 不明: 0, 推定: 1, 確認済み: 2 };

/** 複数の値から作った結果は、いちばん弱い確からしさになる */
export function weakestConfidence(items: Sourced[]): Confidence {
  return items.reduce<Confidence>(
    (min, i) => (RANK[i.provenance.confidence] < RANK[min] ? i.provenance.confidence : min),
    items.length ? "確認済み" : "不明"
  );
}
