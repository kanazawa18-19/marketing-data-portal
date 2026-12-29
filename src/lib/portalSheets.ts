// 本人の権限（readonly）でスプレッドシートを読む
import { buildPortalData, type LoadedData } from "./portalData";
import { SHEET_NAMES, type SheetName } from "./sheetSchema";

const API = "https://sheets.googleapis.com/v4/spreadsheets/";
const BASE = `${API}${process.env.NEXT_PUBLIC_SPREADSHEET_ID}`;

export const SPREADSHEET_URL = `https://docs.google.com/spreadsheets/d/${process.env.NEXT_PUBLIC_SPREADSHEET_ID}/edit`;
export const LOGIN_EXPIRED = "ログインの期限が切れました。ログインし直してください。";

async function get(token: string, path: string, base = BASE) {
  const res = await fetch(`${base}${path}`, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) {
    throw new Error(
      res.status === 401
        ? LOGIN_EXPIRED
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

/** 別のスプレッドシート（OTA診断の結果）の先頭シートを読む */
export async function fetchOtaRows(token: string, id: string): Promise<unknown[][]> {
  const base = `${API}${encodeURIComponent(id)}`;
  const meta = await get(token, "?fields=sheets.properties.title", base);
  const title: string | undefined = meta.sheets?.[0]?.properties?.title;
  if (!title) throw new Error("診断シートを読めませんでした");
  const data = await get(token, `/values/${encodeURIComponent(`'${title}'!A1:D2000`)}`, base);
  return data.values ?? [];
}
