// ログイン状態は画面の部品ごとに持つので、変わったら全員が読み直す
export const AUTH_EVENT = "portal-auth-change";
export const STORAGE_KEY_TOKEN = "gapi_token";
export const STORAGE_KEY_USER = "gapi_user";
export const STORAGE_KEY_EXPIRY = "gapi_expiry";

export function readSession(storage: Pick<Storage, "getItem">, now: number) {
  const token = storage.getItem(STORAGE_KEY_TOKEN);
  if (!token || Number(storage.getItem(STORAGE_KEY_EXPIRY) ?? 0) <= now) return { token: null, user: null };
  return { token, user: storage.getItem(STORAGE_KEY_USER) };
}

/** 取得の結果は、今のログイン・今の読み込み回のものだけを画面に出す */
export function currentResult<T extends { key: string }>(result: T | null, key: string): T | null {
  return result?.key === key ? result : null;
}
