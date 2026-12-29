import { readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";
import { describe, expect, it, vi } from "vitest";
import { parseMonth } from "../src/domain/dates";
import { SHEETS } from "../src/lib/sheetSchema";

/** GAS のファイルを、偽物の Google サービスと一緒に読み込む */
function load(globals: Record<string, unknown> = {}) {
  const code = ["setup.gs", "collect.gs"].map((f) => readFileSync(new URL(f, import.meta.url), "utf8")).join("\n");
  return runInContext(
    `${code}\n;({ SHEETS, TARGETS, sourceBlockReason, escapeCell, planRows, runCollection, setupSheets })`,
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
    load({ SpreadsheetApp: { getActiveSpreadsheet: () => ({ getSheetByName: sheet }) } }).setupSheets();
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
      ["架空指標", "県", "長野県", "2026/02", "'=1+1", "", "", "https://example.com/a.csv", "2026-01-10", "推定"],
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
