// 公式サイトと予約ページを読んだ記録からの判定（ADD-015/019/022/023）
import { latestBy } from "./records";
import type { EngineRule, SiteCheck } from "./types";

export const siteChecksAt = (checks: SiteCheck[], facilityId: string, date: string) =>
  latestBy(checks.filter((c) => c.facilityId === facilityId), (c) => [c.kind, c.url], date);

export type EntryState = "開けた" | "リンク切れ" | "つながらない" | "確かめられない";

/** 拒否や転送は、利用者に開けないとは限らないので障害にしない */
export function entryState(result: string): EntryState {
  const code = Number(result);
  if (result === "接続失敗" || (code >= 500 && code < 600)) return "つながらない";
  if (code === 404 || code === 410) return "リンク切れ";
  if (code >= 200 && code < 300) return "開けた";
  return "確かめられない";
}

export const entryProblem = (state: EntryState) => state === "リンク切れ" || state === "つながらない";

const matches = (link: string, pattern: string) => link.toLowerCase().includes(pattern.trim().toLowerCase());

/** 対応表の特徴を含むリンクから、使っていそうな予約エンジンを挙げる */
export function detectEngines(links: string[], rules: EngineRule[]): { name: string; link: string }[] {
  const found = new Map<string, string>();
  for (const rule of rules) {
    const link = links.find((l) => matches(l, rule.pattern));
    if (link && !found.has(rule.name)) found.set(rule.name, link);
  }
  return Array.from(found, ([name, link]) => ({ name, link }));
}

const BOOKING_WORDS = /reserv|booking|yoyaku|予約/i;

export interface SiteFindings {
  page: SiteCheck | null; // 読めた公式サイトのページ。null なら以下は判定していない
  line: "リンクあり" | "公式サイトでは見当たらない" | "取れていない";
  engines: { name: string; link: string }[];
  improvements: string[]; // 改善の候補
  unknown: string[]; // 取れていない項目
}

export function siteFindings(checks: SiteCheck[], rules: EngineRule[]): SiteFindings {
  const page =
    checks
      .filter((c) => c.kind === "公式サイト" && entryState(c.result) === "開けた")
      // 手入力で何も読み取っていない行は、判定の材料にしない
      .filter((c) => c.viewport || c.links.length)
      .sort((a, b) => b.provenance.fetchedOn.localeCompare(a.provenance.fetchedOn))[0] ?? null;
  if (!page) {
    return { page, line: "取れていない", engines: [], improvements: [], unknown: ["公式サイトの内容"] };
  }

  const improvements: string[] = [];
  const unknown: string[] = [];
  const engines = detectEngines(page.links, rules);
  // 末尾の … は、収集でリンクを全部は残せなかった印（gas/site.gs）
  const cut = page.links.includes("…");

  if (page.viewport === "無") improvements.push("スマホ向けの表示指定が見当たらない");
  else if (page.viewport !== "有") unknown.push("スマホ表示");

  const languages = new Set(page.languages.map((l) => l.toLowerCase().split("-")[0]).filter((l) => l !== "x"));
  if (!languages.size) unknown.push("言語");
  else if (languages.size === 1) improvements.push("日本語以外のページの指定が見当たらない");

  if (!page.links.length) unknown.push("リンク（予約の入口・LINE）");
  else if (!engines.length && !page.links.some((l) => BOOKING_WORDS.test(l))) {
    if (cut) unknown.push("予約の入口（リンクが多く一部しか読めていない）");
    else improvements.push("予約の入口のリンクが見当たらない");
  }

  const hasLine = page.links.some((l) => /\/\/([a-z0-9-]+\.)?(line\.me|lin\.ee)\//i.test(l));
  return {
    page,
    line: hasLine ? "リンクあり" : page.links.length && !cut ? "公式サイトでは見当たらない" : "取れていない",
    engines,
    improvements,
    unknown,
  };
}
