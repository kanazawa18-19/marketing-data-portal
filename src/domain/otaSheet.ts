// MA が作る OTA 診断シート（A:分類 B:チェック項目 C:評価 D:コメント）の読み取りと比較（ADD-021/167/201）
// MA 側の形は web-engagement-tool の src/lib/otaDiagnosisSheet.ts と otaChecklistTemplate.ts

export interface OtaItem {
  category: string;
  label: string;
  score: number | null; // null は評価が入っていない
  comment: string;
}

export interface OtaSection {
  media: string;
  items: OtaItem[];
}

/** 自動では掲載ページを読み取れない媒体（ADD-201） */
const UNREADABLE = ["Expedia", "一休", "Yahoo"];

export const readability = (media: string) =>
  UNREADABLE.some((name) => media.includes(name)) ? "今は読み取れない" : "読み取り対象";

export function parseOtaSheet(rows: unknown[][]): OtaSection[] {
  const sections: OtaSection[] = [];
  let category = "";
  for (const raw of rows) {
    const [a, b, c, d] = [0, 1, 2, 3].map((i) => String(raw?.[i] ?? "").trim());
    if (a && /チェック$/.test(a)) {
      sections.push({ media: a.replace(/(サイト)?チェック$/, ""), items: [] });
      category = "";
      continue;
    }
    if (a === "施設紹介" && b === "チェック項目") continue;
    if (a) category = a;
    const section = sections[sections.length - 1];
    if (!section || !b) continue;
    const score = c === "" ? NaN : Number(c.normalize("NFKC"));
    section.items.push({ category, label: b, score: Number.isFinite(score) ? score : null, comment: d });
  }
  return sections;
}

export function summarize(section: OtaSection) {
  const scored = section.items.filter((i) => i.score !== null);
  return {
    scored: scored.length,
    unscored: section.items.length - scored.length,
    average: scored.length ? scored.reduce((n, i) => n + i.score!, 0) / scored.length : null,
  };
}

export interface OtaDrop {
  media: string;
  category: string;
  label: string;
  before: number;
  after: number;
  comment: string;
}

/** 下がった項目だけを返す。片方に点が無い項目は「下がった」とせず件数で知らせる */
export function compareOtaSheets(previous: OtaSection[], current: OtaSection[]) {
  const key = (media: string, i: OtaItem) => JSON.stringify([media, i.category, i.label]);
  const after = new Map(current.flatMap((s) => s.items.map((i) => [key(s.media, i), i] as const)));
  const drops: OtaDrop[] = [];
  let lost = 0;
  for (const s of previous) {
    for (const item of s.items) {
      if (item.score === null) continue;
      const now = after.get(key(s.media, item));
      if (!now || now.score === null) lost += 1;
      else if (now.score < item.score) {
        drops.push({
          media: s.media, category: item.category, label: item.label,
          before: item.score, after: now.score, comment: now.comment,
        });
      }
    }
  }
  return { drops, lost };
}

/** 診断シートのURLからIDを取り出す。Googleスプレッドシート以外は読まない */
export function spreadsheetId(url: string): string | null {
  return url.match(/^https:\/\/docs\.google\.com\/spreadsheets\/d\/([A-Za-z0-9_-]+)/)?.[1] ?? null;
}
