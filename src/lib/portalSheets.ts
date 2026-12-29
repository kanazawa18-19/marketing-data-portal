// 本人の権限（readonly）でスプレッドシートを読む
import { buildPortalData, type LoadedData } from "./portalData";
import { SHEET_NAMES, type SheetName } from "./sheetSchema";

const BASE = `https://sheets.googleapis.com/v4/spreadsheets/${process.env.NEXT_PUBLIC_SPREADSHEET_ID}`;

async function get(token: string, path: string) {
  const res = await fetch(`${BASE}${path}`, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) {
    throw new Error(
      res.status === 401
        ? "ログインの期限が切れました。ログインし直してください。"
        : `スプレッドシートを読めませんでした（${res.status}）`
    );
  }
  return res.json();
}

export async function fetchPortalData(token: string): Promise<LoadedData> {
  // 無いシートを指定すると全体が失敗するので、先にシート名の一覧を取る
  const meta = await get(token, "?fields=sheets.properties.title");
  const titles = new Set<string>(
    (meta.sheets ?? []).map((s: { properties: { title: string } }) => s.properties.title)
  );
  const names = SHEET_NAMES.filter((n) => titles.has(n));
  const values: Partial<Record<SheetName, string[][]>> = {};
  if (names.length) {
    const query = names.map((n) => `ranges=${encodeURIComponent(`'${n}'`)}`).join("&");
    const data = await get(token, `/values:batchGet?${query}`);
    // 返る順番は指定した順
    names.forEach((n, i) => (values[n] = data.valueRanges?.[i]?.values ?? []));
  }
  return buildPortalData(values);
}
