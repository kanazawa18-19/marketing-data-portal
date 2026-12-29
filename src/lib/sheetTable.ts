// シートの値（1行目が見出し）を、列の名前で読める行にする

export type SheetStatus =
  | { state: "ok"; rows: Row[] }
  | { state: "noSheet" }
  | { state: "missingColumns"; columns: string[] };

export interface Row {
  line: number; // シート上の行番号
  get: (column: string) => string;
}

export function readTable(values: string[][] | null, required: readonly string[]): SheetStatus {
  if (!values) return { state: "noSheet" };
  const header = (values[0] ?? []).map((h) => String(h).trim());
  const columns = required.filter((c) => !header.includes(c));
  if (columns.length) return { state: "missingColumns", columns };

  const index = new Map(required.map((c) => [c, header.indexOf(c)]));
  const rows = values.slice(1).flatMap((cells, i) => {
    if (!cells.some((c) => String(c ?? "").trim())) return [];
    // 数式よけに収集が付けた ' が文字として残っていたら外す
    const get = (column: string) => String(cells[index.get(column)!] ?? "").trim().replace(/^'(?=[=+\-@])/, "");
    return [{ line: i + 2, get }];
  });
  return { state: "ok", rows };
}
