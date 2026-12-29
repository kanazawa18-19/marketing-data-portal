"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { AUTH_EVENT, STORAGE_KEY_EXPIRY, STORAGE_KEY_TOKEN, STORAGE_KEY_USER, readSession } from "@/lib/authSession";

export interface GoogleUser {
  name: string;
  email: string;
  picture: string;
}

declare global {
  interface Window {
    google: {
      accounts: {
        oauth2: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            callback: (resp: { access_token?: string; expires_in?: number; error?: string }) => void;
          }) => { requestAccessToken: (opts?: { prompt: string }) => void };
        };
      };
    };
  }
}

const SCOPE =
  "https://www.googleapis.com/auth/drive.readonly https://www.googleapis.com/auth/spreadsheets.readonly openid email profile";
const CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID!;

export function useGoogleAuth() {
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [user, setUser] = useState<GoogleUser | null>(null);
  const [ready, setReady] = useState(false); // localStorageの読み込み完了フラグ
  const [scriptReady, setScriptReady] = useState(false);
  const tokenClientRef = useRef<{ requestAccessToken: (opts?: { prompt: string }) => void } | null>(null);

  // Load saved session
  useEffect(() => {
    const sync = () => {
      const session = readSession(localStorage, Date.now());
      setAccessToken(session.token);
      setUser(session.user ? JSON.parse(session.user) : null);
    };
    sync();
    setReady(true); // 読み込み完了（token有無に関わらず）
    // 他の部品・他のタブでのログアウトや切り替えも反映する
    window.addEventListener(AUTH_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(AUTH_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  // Load GSI script
  useEffect(() => {
    if (typeof window === "undefined") return;
    const existing = document.getElementById("gsi-script");
    if (existing) {
      if (window.google) setScriptReady(true);
      else existing.addEventListener("load", () => setScriptReady(true), { once: true });
      return;
    }
    const script = document.createElement("script");
    script.id = "gsi-script";
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.defer = true;
    script.onload = () => setScriptReady(true);
    document.body.appendChild(script);
  }, []);

  // Initialize token client when script is ready
  useEffect(() => {
    if (!scriptReady || !window.google) return;
    tokenClientRef.current = window.google.accounts.oauth2.initTokenClient({
      client_id: CLIENT_ID,
      scope: SCOPE,
      callback: async (response) => {
        if (response.error || !response.access_token) return;
        const token = response.access_token;
        const expiry = Date.now() + (response.expires_in ?? 3600) * 1000 - 60_000;
        // 前のアカウントの名前を残さない
        localStorage.removeItem(STORAGE_KEY_USER);
        localStorage.setItem(STORAGE_KEY_TOKEN, token);
        localStorage.setItem(STORAGE_KEY_EXPIRY, String(expiry));
        window.dispatchEvent(new Event(AUTH_EVENT));

        try {
          const info = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
            headers: { Authorization: `Bearer ${token}` },
          }).then((r) => r.json());
          const u: GoogleUser = { name: info.name, email: info.email, picture: info.picture };
          // 待っている間にログアウト・切り替えがあれば捨てる
          if (localStorage.getItem(STORAGE_KEY_TOKEN) !== token) return;
          localStorage.setItem(STORAGE_KEY_USER, JSON.stringify(u));
          window.dispatchEvent(new Event(AUTH_EVENT));
        } catch {
          // ignore
        }
      },
    });
  }, [scriptReady]);

  const signIn = useCallback(() => {
    tokenClientRef.current?.requestAccessToken({ prompt: "consent" });
  }, []);

  const signOut = useCallback(() => {
    localStorage.removeItem(STORAGE_KEY_TOKEN);
    localStorage.removeItem(STORAGE_KEY_USER);
    localStorage.removeItem(STORAGE_KEY_EXPIRY);
    window.dispatchEvent(new Event(AUTH_EVENT));
  }, []);

  return { accessToken, user, signIn, signOut, ready };
}
