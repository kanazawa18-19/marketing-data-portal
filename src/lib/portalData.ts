// シートの行を domain の型にする。読めない行は黙って捨てず、issues に理由を残す
import { parseDate, parseMonth } from "@/domain/dates";
import { makeProvenance, safeUrl } from "@/domain/provenance";
import {
  ADOPTION_STATES, EVENT_KINDS, ROLES,
  type Conditions, type PortalData,
} from "@/domain/types";
import { SHEETS, SHEET_NAMES, type SheetName } from "./sheetSchema";
import { readTable, type Row, type SheetStatus } from "./sheetTable";

export interface Issue {
  sheet: SheetName;
  line: number;
  message: string;
}

export interface SheetProblem {
  sheet: SheetName;
  missingColumns: string[] | null; // null はシート自体が無い
}

export interface LoadedData {
  data: PortalData;
  problems: SheetProblem[];
  issues: Issue[];
}

class Skip extends Error {}

export function buildPortalData(values: Partial<Record<SheetName, string[][] | null>>): LoadedData {
  const tables = {} as Record<SheetName, SheetStatus>;
  const problems: SheetProblem[] = [];
  const issues: Issue[] = [];
  for (const name of SHEET_NAMES) {
    const t = readTable(values[name] ?? null, SHEETS[name]);
    tables[name] = t;
    if (t.state === "noSheet") problems.push({ sheet: name, missingColumns: null });
    if (t.state === "missingColumns") problems.push({ sheet: name, missingColumns: t.columns });
  }

  function read<T>(sheet: SheetName, convert: (c: Cells) => T, uniqueKey?: (item: T) => string): T[] {
    const t = tables[sheet];
    if (t.state !== "ok") return [];
    const seen = new Set<string>();
    return t.rows.flatMap((row) => {
      const note = (message: string) => issues.push({ sheet, line: row.line, message });
      try {
        const item = convert(cells(row, note));
        const key = uniqueKey?.(item);
        if (key !== undefined) {
          if (seen.has(key)) throw new Skip(`番号が重複（${key}）`);
          seen.add(key);
        }
        return [item];
      } catch (e) {
        if (!(e instanceof Skip)) throw e;
        note(`${e.message}のため、この行は使っていません`);
        return [];
      }
    });
  }

  const data: PortalData = {
    sources: read("収集許可", (c) => ({
      id: c.need("取得元番号"), name: c.need("取得元名"), url: safeUrl(c.text("URL")), purpose: c.text("目的"),
      termsUrl: safeUrl(c.text("規約URL")), termsCheckedOn: c.text("規約確認日"), intervalDays: c.number("頻度日数", 0),
      state: c.text("状態") === "許可" ? ("許可" as const) : ("停止" as const), target: c.text("取込先シート"),
      lastRun: c.text("最終実行日時"), lastResult: c.text("最終結果"),
    }), (s) => s.id),
    facilities: read("施設台帳", (c) => ({
      id: c.need("施設番号"), name: c.need("施設名"), prefecture: c.text("都道府県"), city: c.text("市区町村"),
      lat: c.number("緯度", -90, 90), lng: c.number("経度", -180, 180), type: c.text("施設タイプ"),
      rooms: c.number("客室数", 0), priceRange: c.text("価格帯"), onsen: c.text("温泉"),
      crmUrl: safeUrl(c.text("CRM参照URL")), provenance: c.source(),
    }), (f) => f.id),
    organizations: read("組織", (c) => ({
      id: c.need("組織番号"), name: c.need("組織名"), kind: c.text("種別"), provenance: c.source(),
    }), (o) => o.id),
    relations: read("施設の関係", (c) => ({
      facilityId: c.need("施設番号"), role: c.oneOf("役割", ROLES), orgId: c.need("組織番号"),
      start: c.date("開始日"), end: c.date("終了日"), provenance: c.source(),
    })),
    services: read("自社サービス", (c) => ({
      id: c.need("サービス番号"), name: c.need("サービス名"), conditions: c.conditions(),
      leadDays: c.number("準備日数", 0), provenance: c.source(),
    }), (s) => s.id),
    adoptions: read("導入状況", (c) => ({
      facilityId: c.need("施設番号"), serviceId: c.need("サービス番号"), state: c.oneOf("状態", ADOPTION_STATES),
      start: c.date("開始日"), end: c.date("終了日"), provenance: c.source(),
    })),
    cases: read("導入事例", (c) => ({
      id: c.need("事例番号"), serviceId: c.need("サービス番号"), facilityId: c.need("施設番号"),
      title: c.need("事例名"), url: safeUrl(c.text("事例URL")), provenance: c.source(),
    }), (x) => x.id),
    market: read("市場指標", (c) => {
      const month = parseMonth(c.need("対象月"));
      if (!month) throw new Skip("対象月の形が違う（2026/01 の形）");
      return {
        metric: c.need("指標名"), areaKind: c.text("地域区分"), area: c.need("地域"), month,
        value: c.number("値"), unit: c.text("単位"), sample: c.number("母数", 0), provenance: c.source(),
      };
    }),
    regionEvents: read("地域の出来事", (c) => ({
      kind: c.text("種類"), prefecture: c.text("都道府県"), city: c.text("市区町村"), name: c.need("名称"),
      start: c.needDate("開始日"), end: c.date("終了日"), detail: c.text("内容"), provenance: c.source(),
    })),
    jobs: read("求人", (c) => ({
      facilityId: c.need("施設番号"), job: c.text("職種"), start: c.date("掲載開始日"), end: c.date("掲載終了日"),
      headcount: c.number("募集人数", 0), provenance: c.source(),
    })),
    subsidies: read("補助金", (c) => ({
      id: c.need("補助金番号"), name: c.need("名称"), deadline: c.date("締切日"), conditions: c.conditions(),
      serviceIds: c.list("対象サービス番号"), note: c.text("条件メモ"), provenance: c.source(),
    }), (s) => s.id),
    deals: read("案件", (c) => ({
      id: c.need("案件番号"), facilityId: c.need("施設番号"), serviceId: c.need("サービス番号"),
      state: c.text("状態"), crmUrl: safeUrl(c.text("CRM参照URL")), provenance: c.source(),
    }), (d) => d.id),
    facilityEvents: read("施設の出来事", (c) => {
      const facilityId = c.text("施設番号");
      const facilityName = c.text("施設名");
      if (!facilityId && !facilityName) throw new Skip("施設番号と施設名の両方が空");
      return {
        facilityId, facilityName, prefecture: c.text("都道府県"), kind: c.oneOf("種類", EVENT_KINDS),
        date: c.needDate("日付"), endDate: c.date("終了予定日"), note: c.text("メモ"), provenance: c.source(),
      };
    }),
  };

  return { data, problems, issues };
}

type Cells = ReturnType<typeof cells>;

function cells(row: Row, note: (message: string) => void) {
  const text = (column: string) => row.get(column);
  const need = (column: string) => {
    const v = text(column);
    if (!v) throw new Skip(`${column}が空`);
    return v;
  };
  // 日付を読み違えると有効期間が変わるので、行ごと使わない
  const date = (column: string) => {
    const v = text(column);
    if (!v) return "";
    const d = parseDate(v);
    if (!d) throw new Skip(`${column}の形が違う（2026/01/31 の形）`);
    return d;
  };
  const needDate = (column: string) => {
    need(column);
    return date(column);
  };
  const toNumber = (column: string, min: number, max: number) => {
    const v = text(column).normalize("NFKC").replace(/[,%]/g, "").replace(/室$/, "");
    if (!v) return null;
    const n = Number(v);
    return Number.isFinite(n) && n >= min && n <= max ? n : undefined;
  };
  // 読めない数字は 0 にせず「不明」にする
  const number = (column: string, min = -Infinity, max = Infinity) => {
    const n = toNumber(column, min, max);
    if (n !== undefined) return n;
    note(`${column}が数字として読めないため、不明として扱っています`);
    return null;
  };
  const list = (column: string) => text(column).split(/[、,，・\s]+/).filter(Boolean);
  const oneOf = <T extends string>(column: string, allowed: readonly T[]) => {
    const v = need(column) as T;
    if (!allowed.includes(v)) throw new Skip(`${column}が ${allowed.join(" / ")} ではない`);
    return v;
  };
  const conditions = (): Conditions => {
    // 条件が読めないまま「条件なし」にすると候補が広がるので、行ごと使わない
    const limit = (column: string) => {
      const n = toNumber(column, 0, Infinity);
      if (n === undefined) throw new Skip(`${column}が数字ではない`);
      return n;
    };
    return {
      types: list("対象施設タイプ"), prefectures: list("対象都道府県"),
      minRooms: limit("最小客室数"), maxRooms: limit("最大客室数"),
    };
  };
  const source = () => {
    const fetched = text("取得日");
    return makeProvenance(text("出典URL"), parseDate(fetched) ?? "", text("確度"));
  };
  return { text, need, date, needDate, number, list, oneOf, conditions, source };
}
