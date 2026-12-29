// レビュー指摘の再発防止（収集）
import { readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";
import { describe, expect, it, vi } from "vitest";
import { parseMonth } from "../src/domain/dates";
import { SHEETS, type SheetName } from "../src/lib/sheetSchema";

function load(globals: Record<string, unknown> = {}) {
  const code = ["setup.gs", "collect.gs", "site.gs"].map((f) => readFileSync(new URL(f, import.meta.url), "utf8")).join("\n");
  return runInContext(`${code}\n;({ hostOf, sourceBlockReason, planRows, runCollection, pageFacts })`, createContext(globals));
}
const plain = <T>(v: T): T => JSON.parse(JSON.stringify(v));

/** 見出し名で行を作る */
const row = (sheet: SheetName, values: Record<string, string>) => SHEETS[sheet].map((c) => values[c] ?? "");
const config = (over: Record<string, string> = {}) =>
  row("収集許可", {
    取得元番号: "G1", 取得元名: "架空", URL: "https://example.com/a.csv", 目的: "確認", 規約URL: "https://example.com/t",
    規約確認日: "2026-01-01", 頻度日数: "1", 状態: "許可", 取込先シート: "市場指標", ...over,
  });

/** 書き込みを配列に反映する偽物のスプレッドシート */
function book(sheets: Record<string, string[][]>) {
  const sheet = (name: string) => ({
    getDataRange: () => ({ getDisplayValues: () => sheets[name].map((r) => [...r]) }),
    getLastRow: () => sheets[name].length,
    getRange: (line: number, col: number) => ({
      setNumberFormat: () => {},
      setValues: (v: string[][]) => plain(v).forEach((r, i) => (sheets[name][line - 1 + i] = r)),
      setValue: (v: string) => (sheets[name][line - 1][col - 1] = v),
    }),
  });
  return { getSheetByName: sheet };
}
const run = (sheets: Record<string, string[][]>, fetch: unknown, rows: string[][] = []) =>
  load({
    UrlFetchApp: { fetch },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} }) },
    Utilities: { formatDate: () => "2026-01-10", parseCsv: () => rows },
    SpreadsheetApp: { getActiveSpreadsheet: () => book(sheets) },
  }).runCollection();
const ok = (body = "", type = "text/html") => ({
  getResponseCode: () => 200, getContentText: () => body, getHeaders: () => ({ "Content-Type": type }),
});

describe("取得先の制限", () => {
  const gas = load();
  it.each([
    "http://example.com/", "https://user@example.com/", "https://example.com:8443/", "https://example.com\\@evil.example/",
    "https://", "example.com",
  ])("%s は読まない", (url) => {
    expect(gas.hostOf(url)).toBe("");
  });
  it("ホストが取れない取得元は動かさず、http のページも読まない", () => {
    const fetch = vi.fn(() => ok());
    run({
      収集許可: [[...SHEETS.収集許可], config({ URL: "https://user@example.com/", 取込先シート: "サイト確認" })],
      サイトの確認対象: [[...SHEETS.サイトの確認対象], ["F1", "公式サイト", "http://example.com/", "G1"]],
      サイト確認: [[...SHEETS.サイト確認]],
    }, fetch);
    expect(fetch).not.toHaveBeenCalled();
  });
  it("転送先が空なら追わない", () => {
    const fetch = vi.fn(() => ({ getResponseCode: () => 302, getHeaders: () => ({}) }));
    run({
      収集許可: [[...SHEETS.収集許可], config({ 取込先シート: "サイト確認" })],
      サイトの確認対象: [[...SHEETS.サイトの確認対象], ["F1", "公式サイト", "https://example.com/", "G1"]],
      サイト確認: [[...SHEETS.サイト確認]],
    }, fetch);
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});

describe("実行中の変化", () => {
  it("行が動いたら番号で書き戻し、途中で停止した取得元は読まない", () => {
    const second = config({ 取得元番号: "G2", URL: "https://example.com/b.csv" });
    const sheets = { 収集許可: [[...SHEETS.収集許可], config(), second], 市場指標: [[...SHEETS.市場指標]] };
    const state = SHEETS.収集許可.indexOf("状態");
    const fetch = vi.fn(() => {
      // 取得中に行が足され、次の取得元が停止される
      sheets.収集許可.splice(1, 0, config({ 取得元番号: "G0", 状態: "停止" }));
      second[state] = "停止";
      return ok();
    });
    run(sheets, fetch, [["指標名", "地域区分", "地域", "対象月"]]);
    expect(fetch).toHaveBeenCalledTimes(1);
    const last = SHEETS.収集許可.indexOf("最終結果");
    expect(sheets.収集許可.slice(1).map((r) => r[last])).toEqual(["", "0件を追記", ""]);
  });
});

describe("追記と更新", () => {
  const gas = load();
  const plan = (sheet: SheetName, existing: string[][], csv: string[][]) =>
    plain(gas.planRows(sheet, [[...SHEETS[sheet]], ...existing], csv, "https://example.com/a.csv", "2026-01-10")) as string[][];
  const columns = ["指標名", "地域区分", "地域", "対象月", "値"];
  const line = (month: string, value: string) => ["架空指標", "県", "長野県", month, value];

  it("取り込み済みの行を除いてから上限で切るので、1001行目以降も入る", () => {
    const csv = [columns, ...Array.from({ length: 1100 }, (_, i) => line(`${1000 + i}/01`, "1"))];
    const first = plan("市場指標", [], csv);
    expect(first).toHaveLength(1000);
    expect(plan("市場指標", first, csv)).toHaveLength(100);
  });
  it("内容が変われば足し、同じなら足さない。別の出典の訂正は上書きしない", () => {
    const old = row("市場指標", { 指標名: "架空指標", 地域区分: "県", 地域: "長野県", 対象月: "2025-12", 値: "1", 単位: "件", 出典URL: "https://example.com/a.csv", 取得日: "2026-01-01" });
    expect(plan("市場指標", [old], [columns, line("2025/12", "1")])).toEqual([]);
    const updated = plan("市場指標", [old], [columns, line("2025/12", "2")]);
    expect(updated[0][SHEETS.市場指標.indexOf("値")]).toBe("2");
    expect(updated[0][SHEETS.市場指標.indexOf("単位")]).toBe("件"); // CSVに無い列は引き継ぐ
    const fixed = row("市場指標", { 指標名: "架空指標", 地域区分: "県", 地域: "長野県", 対象月: "2025-12", 値: "3", 出典URL: "https://example.com/fix", 取得日: "2026-01-05" });
    expect(plan("市場指標", [old, fixed], [columns, line("2025/12", "1")])).toEqual([]);
  });
  it("月末日付の対象月は YYYY-MM で書く", () => {
    const [added] = plan("市場指標", [], [columns, line("2026/01/31", "1")]);
    expect(parseMonth(added[SHEETS.市場指標.indexOf("対象月")])).toBe("2026-01");
  });
});

describe("公開ページ", () => {
  const sheets = (pages: string[][], done: string[][]) => ({
    収集許可: [[...SHEETS.収集許可], config({ 取込先シート: "サイト確認" })],
    サイトの確認対象: [[...SHEETS.サイトの確認対象], ...pages],
    サイト確認: [[...SHEETS.サイト確認], ...done],
  });
  it("30件を超えても、未確認・確認が古いページから読む", () => {
    const url = (i: number) => `https://example.com/${i}`;
    const pages = Array.from({ length: 32 }, (_, i) => ["F1", "公式サイト", url(i), "G1"]);
    const done = Array.from({ length: 30 }, (_, i) =>
      row("サイト確認", { 施設番号: "F1", 区分: "公式サイト", URL: url(i), 取得日: i === 29 ? "2026-01-01" : "2026-01-09" }));
    const fetch = vi.fn<(u: string) => unknown>(() => ok());
    run(sheets(pages, done), fetch);
    expect(fetch.mock.calls.slice(0, 3).map((c) => c[0])).toEqual([url(30), url(31), url(29)]);
  });
  it("HTMLでない応答は中身を判定の材料にしない", () => {
    const data = sheets([["F1", "公式サイト", "https://example.com/", "G1"]], []);
    run(data, () => ok("%PDF", "application/pdf"));
    const written = data.サイト確認[1];
    expect(written[SHEETS.サイト確認.indexOf("結果")]).toBe("200");
    expect(written[SHEETS.サイト確認.indexOf("スマホ指定")]).toBe("");
  });
  it("リンクを残しきれなければ印を付ける", () => {
    const html = Array.from({ length: 2000 }, (_, i) => `<a href="/page-${i}-xxxxxxxxxxxxxxxx">a</a>`).join("");
    expect(load().pageFacts(html, "https://example.com/").リンク.endsWith(" …")).toBe(true);
  });
});
