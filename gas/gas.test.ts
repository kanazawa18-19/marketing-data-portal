import { readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";
import { describe, expect, it, vi } from "vitest";
import { parseMonth } from "../src/domain/dates";
import { SHEETS } from "../src/lib/sheetSchema";

/** GAS のファイルを、偽物の Google サービスと一緒に読み込む */
function load(globals: Record<string, unknown> = {}) {
  const code = ["setup.gs", "collect.gs", "site.gs"].map((f) => readFileSync(new URL(f, import.meta.url), "utf8")).join("\n");
  return runInContext(
    `${code}\n;({ SHEETS, TARGETS, sourceBlockReason, escapeCell, planRows, runCollection, setupSheets, hostOf, absoluteUrl, pageFacts })`,
    createContext(globals)
  );
}

const source = (over: Record<string, string> = {}) => ({
  取得元番号: "G1", 取得元名: "架空の取得元", URL: "https://example.com/a.csv", 目的: "確認用",
  規約URL: "https://example.com/terms", 規約確認日: "2026-01-01", 頻度日数: "7", 状態: "許可",
  取込先シート: "市場指標", 最終実行日時: "", ...over,
});

describe("シート定義", () => {
  it("画面側と GAS 側の列が一致する", () => {
    expect(JSON.parse(JSON.stringify(load().SHEETS))).toEqual(SHEETS);
  });

  it("ある見出しは残し、足りない列だけを右に足す", () => {
    const written: unknown[][] = [];
    const sheet = (name: string) => {
      const header: string[] = name === "組織" ? ["独自の列", "組織番号"] : [...SHEETS[name as keyof typeof SHEETS]];
      return {
        getLastColumn: () => header.length,
        getMaxColumns: () => 26,
        getRange: (row: number, col: number) => ({
          getDisplayValues: () => [header],
          setValues: (v: string[][]) => written.push([name, row, col, [...v[0]]]),
        }),
      };
    };
    const lock = { waitLock: vi.fn(), releaseLock: vi.fn() };
    const SpreadsheetApp = { getActiveSpreadsheet: () => ({ getSheetByName: sheet }), flush: () => {} };
    load({ SpreadsheetApp, LockService: { getScriptLock: () => lock } }).setupSheets();
    // 二重実行で見出しが二重にならないよう、ロックを取ってから書く
    expect(lock.waitLock).toHaveBeenCalled();
    expect(lock.releaseLock).toHaveBeenCalled();
    expect(written).toEqual([["組織", 1, 3, ["組織名", "種別", "出典URL", "取得日", "確度"]]]);
  });
});

describe("収集の許可", () => {
  const gas = load();
  it.each([
    [{ 状態: "" }, "停止中"],
    [{ 状態: "停止" }, "停止中"],
    [{ 目的: "" }, "未記入"],
    [{ 規約確認日: "" }, "未記入"],
    [{ URL: "http://example.com/a.csv" }, "https"],
    [{ 取込先シート: "導入状況" }, "できないシート"],
    [{ 最終実行日時: "2026/01/05" }, "次の実行日の前"],
  ])("%o は動かさない", (over, reason) => {
    expect(gas.sourceBlockReason(source(over), "2026-01-10")).toContain(reason);
  });
  it("条件がそろい、間隔が空いていれば動かす", () => {
    expect(gas.sourceBlockReason(source({ 最終実行日時: "2026-01-03" }), "2026-01-10")).toBe("");
  });

  it("停止の取得元には接続しない", () => {
    const fetch = vi.fn();
    const rows = [Object.keys(source()).concat("最終結果"), Object.values(source({ 状態: "停止" })).concat("")];
    load({
      UrlFetchApp: { fetch },
      LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} }) },
      Utilities: { formatDate: () => "2026-01-10" },
      SpreadsheetApp: {
        getActiveSpreadsheet: () => ({ getSheetByName: () => ({ getDataRange: () => ({ getDisplayValues: () => rows }) }) }),
      },
    }).runCollection();
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe("追記する行", () => {
  const gas = load();
  const header = [...SHEETS["市場指標"]];
  const plan = (existing: string[][], csv: string[][]) =>
    JSON.parse(JSON.stringify(gas.planRows("市場指標", [header, ...existing], csv, "https://example.com/a.csv", "2026-01-10")));

  it("重複を飛ばし、出典と取得日を付け、確認済みにはしない", () => {
    const rows = plan(
      [["架空指標", "県", "長野県", "2026/01/01", "1", "件", "50", "", "", ""]],
      [
        ["地域", "指標名", "地域区分", "対象月", "値", "確度"],
        ["長野県", "架空指標", "県", "2026/01", "1", ""],
        ["長野県", "架空指標", "県", "2026/02", "=1+1", "確認済み"],
      ]
    );
    expect(rows).toEqual([
      ["架空指標", "県", "長野県", "2026-02", "'=1+1", "", "", "https://example.com/a.csv", "2026-01-10", "推定"],
    ]);
  });
  it("CSVに見分ける列が無ければ何も書かない", () => {
    expect(() => plan([], [["指標名"]])).toThrow("列が足りない");
  });
  it("数式に見える値だけを無効化する", () => {
    expect(gas.escapeCell("-5")).toBe("-5");
    expect(gas.escapeCell("@x")).toBe("'@x");
  });
  it("シートが月を日付に直しても読める", () => {
    expect(parseMonth("2026/01/01")).toBe("2026-01");
    expect(parseMonth("2026/01/15")).toBeNull();
  });
});

describe("公開ページの確認", () => {
  it("判定の材料だけを抜き出す", () => {
    const html = `<html lang="ja"><head><title>架空ホテル</title><meta name="viewport" content="x">
      <link rel="alternate" hreflang="en" href="/en/"></head><body><!-- <a href="/old"> -->
      <a href="/reserve?a=1&amp;b=2">予約</a><a href="tel:03-0000-0000">電話</a><a href="mailto:a@example.com">m</a>
      <iframe src="//engine.example.net/w"></iframe></body></html>`;
    expect(load().pageFacts(html, "https://example.com/top/index.html")).toEqual({
      ページ名: "架空ホテル", スマホ指定: "有", 言語: "ja、en", 電話番号: "03-0000-0000",
      リンク: "https://example.com/reserve?a=1&b=2 https://engine.example.net/w",
    });
  });

  it("許可した取得元と同じホストだけを読み、別のホストへの転送は追わない", () => {
    const fetch = vi.fn((url: string) => ({
      getResponseCode: () => (url.endsWith("/moved") ? 302 : 404),
      getHeaders: () => ({ Location: "https://other.example.net/" }),
    }));
    const written: string[][] = [];
    const config = source({ URL: "https://example.com/", 取込先シート: "サイト確認" });
    const sheets: Record<string, string[][]> = {
      収集許可: [[...Object.keys(config), "最終結果"], [...Object.values(config), ""]],
      サイトの確認対象: [
        [...SHEETS["サイトの確認対象"]],
        ["F1", "公式サイト", "https://example.com/gone", "G1"],
        ["F1", "予約ページ", "https://example.com/moved", "G1"],
        ["F1", "公式サイト", "https://other.example.net/", "G1"],
        ["F1", "公式サイト", "https://example.com.evil.example/", "G1"],
        ["F1", "公式サイト", "https://example.com/other-source", "G2"],
      ],
      サイト確認: [[...SHEETS["サイト確認"]]],
    };
    const sheet = (name: string) => ({
      getDataRange: () => ({ getDisplayValues: () => sheets[name] }),
      getLastRow: () => sheets[name].length,
      getRange: () => ({
        setNumberFormat: () => {},
        setValues: (v: string[][]) => written.push(...JSON.parse(JSON.stringify(v))),
        setValue: () => {},
      }),
    });
    load({
      UrlFetchApp: { fetch },
      LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} }) },
      Utilities: { formatDate: () => "2026-01-10" },
      SpreadsheetApp: { getActiveSpreadsheet: () => ({ getSheetByName: sheet }) },
    }).runCollection();
    expect(fetch.mock.calls.map((c) => c[0])).toEqual(["https://example.com/gone", "https://example.com/moved"]);
    const column = (name: string) => written.map((row) => row[(SHEETS["サイト確認"] as readonly string[]).indexOf(name)]);
    expect(column("結果")).toEqual(["404", "302"]);
    expect(column("確度")).toEqual(["推定", "推定"]);
  });

  it("取得日が違う料金は、同じ条件でも別の行にする", () => {
    const header = [...SHEETS["料金記録"]];
    const columns = ["施設番号", "販売先", "宿泊日", "人数", "食事", "取消条件"];
    const values = ["F1", "公式", "2026-03-01", "2", "朝食", "無料"];
    const old = header.map((h) => (h === "取得日" ? "2026-01-01" : values[columns.indexOf(h)] ?? ""));
    const rows = load().planRows("料金記録", [header, old], [columns, values], "https://example.com/a.csv", "2026-01-10");
    expect(rows).toHaveLength(1);
  });
});
