import { describe, expect, it } from "vitest";
import { adoptionAt } from "./adoption";
import { checkConditions } from "./conditions";
import { parseDate, parseMonth, todayJst } from "./dates";
import { adoption, facility } from "./fixtures";
import { makeProvenance, safeUrl, weakestConfidence } from "./provenance";
import { orgNamesAt, relationsAt } from "./relations";
import type { Relation } from "./types";

describe("日付", () => {
  it("実在しない日付は読まない", () => {
    expect(parseDate("2026/2/3")).toBe("2026-02-03");
    expect(parseDate("2026-02-30")).toBeNull();
    expect(parseDate("2月3日")).toBeNull();
    expect(parseMonth("2026/3")).toBe("2026-03");
    expect(parseMonth("2026/13")).toBeNull();
  });
  it("今日は日本時間", () => {
    expect(todayJst(new Date("2026-01-01T15:30:00Z"))).toBe("2026-01-02");
  });
});

describe("出典と確からしさ", () => {
  it("http(s) 以外のURLは通さない", () => {
    expect(safeUrl("javascript:alert(1)")).toBe("");
    expect(safeUrl("https://example.com/a")).toBe("https://example.com/a");
  });
  it("出典か取得日が無ければ確認済みにしない", () => {
    expect(makeProvenance("", "2026-01-01", "確認済み").confidence).toBe("不明");
    expect(makeProvenance("https://example.com", "", "確認済み").confidence).toBe("不明");
    expect(makeProvenance("", "", "推定").confidence).toBe("推定");
    expect(makeProvenance("https://example.com", "2026-01-01", "たぶん").confidence).toBe("不明");
  });
  it("合わせた値はいちばん弱い確からしさ", () => {
    const item = (c: string) => ({ provenance: makeProvenance("https://example.com", "2026-01-01", c) });
    expect(weakestConfidence([item("確認済み"), item("推定")])).toBe("推定");
    expect(weakestConfidence([])).toBe("不明");
  });
});

describe("役割と有効期間", () => {
  const rel = (orgId: string, start: string, end: string): Relation => ({
    facilityId: "F1", role: "運営受託", orgId, start, end, provenance: facility().provenance,
  });
  const relations = [rel("O1", "", "2025-03-31"), rel("O2", "2025-04-01", "")];
  const orgs = [{ id: "O1", name: "旧架空運営", kind: "法人", provenance: facility().provenance }];

  it("ある日付の時点で引ける（両端を含む）", () => {
    expect(orgNamesAt(relations, orgs, "F1", "運営受託", "2025-03-31")).toEqual(["旧架空運営"]);
    expect(relationsAt(relations, "F1", "2025-04-01").map((r) => r.orgId)).toEqual(["O2"]);
    expect(orgNamesAt(relations, orgs, "F1", "所有者", "2025-04-01")).toEqual([]);
  });
});

describe("導入状況", () => {
  it("記録が無いのは未導入ではなく不明", () => {
    expect(adoptionAt([], "F1", "S1", "2026-01-01")).toBeNull();
    expect(adoptionAt([adoption({ start: "2027-01-01" })], "F1", "S1", "2026-01-01")).toBeNull();
  });
  it("終了日を過ぎた導入中は解約、後の記録が優先", () => {
    expect(adoptionAt([adoption({ end: "2025-12-31" })], "F1", "S1", "2026-01-01")).toBe("解約");
    const list = [adoption(), adoption({ state: "解約", start: "2025-10-01" })];
    expect(adoptionAt(list, "F1", "S1", "2025-09-30")).toBe("導入中");
    expect(adoptionAt(list, "F1", "S1", "2026-01-01")).toBe("解約");
  });
});

describe("対応条件", () => {
  const c = { types: ["旅館"], prefectures: ["長野県"], minRooms: 30, maxRooms: null };
  it("合う・合わない・不明を分けて理由を返す", () => {
    expect(checkConditions(facility(), c).matched).toHaveLength(3);
    const r = checkConditions(facility({ rooms: null, type: "ホテル" }), c);
    expect(r.unknown).toEqual(["客室数が不明（条件: 30〜室）"]);
    expect(r.unmatched).toHaveLength(1);
  });
});
