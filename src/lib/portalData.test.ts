import { describe, expect, it } from "vitest";
import { buildPortalData } from "./portalData";
import { SHEETS, type SheetName } from "./sheetSchema";

/** 見出しの順を逆にして、列の順番に依存しないことも確かめる */
function sheet(name: SheetName, ...rows: Record<string, string>[]) {
  const header = [...SHEETS[name]].reverse() as string[];
  return [header, ...rows.map((r) => header.map((h) => r[h] ?? ""))];
}

describe("シートの読み取り", () => {
  it("シートが無ければ準備がまだ、列が足りなければ列名を返す", () => {
    const { data, problems } = buildPortalData({ 組織: [["組織番号", "組織名"]] });
    expect(data.facilities).toEqual([]);
    expect(problems).toContainEqual({ sheet: "施設台帳", missingColumns: null });
    expect(problems).toContainEqual({ sheet: "組織", missingColumns: ["種別", "出典URL", "取得日", "確度"] });
  });

  it("列の名前で読み、数字の空欄は 0 にしない", () => {
    const { data, issues } = buildPortalData({
      施設台帳: sheet("施設台帳", { 施設番号: "F1", 施設名: "架空旅館", 客室数: "", CRM参照URL: "javascript:x" }),
    });
    expect(data.facilities[0]).toMatchObject({ name: "架空旅館", rooms: null, lat: null, crmUrl: "" });
    expect(data.facilities[0].provenance.confidence).toBe("不明");
    expect(issues).toEqual([]);
  });

  it("収集の状態は「許可」以外すべて停止", () => {
    const { data } = buildPortalData({
      収集許可: sheet(
        "収集許可",
        { 取得元番号: "G1", 取得元名: "架空A", 状態: "" },
        { 取得元番号: "G2", 取得元名: "架空B", 状態: "OK" },
        { 取得元番号: "G3", 取得元名: "架空C", 状態: "許可" }
      ),
    });
    expect(data.sources.map((s) => s.state)).toEqual(["停止", "停止", "許可"]);
  });

  it("読めない行は理由を残して使わない", () => {
    const { data, issues } = buildPortalData({
      施設台帳: sheet(
        "施設台帳",
        { 施設番号: "F1", 施設名: "架空旅館", 客室数: "約30" },
        { 施設番号: "F1", 施設名: "重複" },
        { 施設名: "番号なし" }
      ),
      施設の関係: sheet("施設の関係", { 施設番号: "F1", 役割: "法人", 組織番号: "O1", 終了日: "来月" }),
      補助金: sheet("補助金", { 補助金番号: "H1", 名称: "架空補助金", 最小客室数: "三十" }),
    });
    expect(data.facilities).toHaveLength(1);
    expect(data.facilities[0].rooms).toBeNull();
    expect(data.relations).toEqual([]);
    expect(data.subsidies).toEqual([]);
    expect(issues.map((i) => [i.sheet, i.line])).toEqual([
      ["施設台帳", 2], ["施設台帳", 3], ["施設台帳", 4], ["施設の関係", 2], ["補助金", 2],
    ]);
  });
});
