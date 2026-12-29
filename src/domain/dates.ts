// 日付は "YYYY-MM-DD"、月は "YYYY-MM" の文字列で扱う。文字列の大小がそのまま前後になる

export function parseDate(value: string): string | null {
  const m = value.trim().match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  if (date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) return null;
  return date.toISOString().slice(0, 10);
}

export function parseMonth(value: string): string | null {
  // シートは「2026/01」を1日の日付に直すことがあるので、1日だけは月として読む
  const m = value.trim().match(/^(\d{4})[-/](\d{1,2})(?:[-/]0?1)?$/);
  if (!m || Number(m[2]) < 1 || Number(m[2]) > 12) return null;
  return `${m[1]}-${m[2].padStart(2, "0")}`;
}

export function addDays(date: string, days: number): string {
  return new Date(Date.parse(date) + days * 86_400_000).toISOString().slice(0, 10);
}

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
}

export function todayJst(now: Date = new Date()): string {
  return new Date(now.getTime() + 9 * 3_600_000).toISOString().slice(0, 10);
}

/** 開始・終了が空欄の場合は「そちら側の期限なし」。両端を含む */
export function isWithin(date: string, start: string, end: string): boolean {
  return (!start || start <= date) && (!end || date <= end);
}
