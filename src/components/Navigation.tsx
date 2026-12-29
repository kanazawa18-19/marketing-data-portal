"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useGoogleAuth } from "@/hooks/useGoogleAuth";

const MENU = [
  { href: "/", label: "ホーム" },
  { href: "/facilities", label: "施設の資料フォルダ" },
  { href: "/timeline", label: "施策タイムライン" },
  { href: "/market", label: "市場・施設" },
  { href: "/diagnosis", label: "施設の診断" },
  { href: "/proposal", label: "提案・効果" },
];

export default function Navigation() {
  const { user, signIn, signOut, accessToken } = useGoogleAuth();
  const pathname = usePathname();

  const links = MENU.map(({ href, label }) => (
    <Link
      key={href}
      href={href}
      className={`inline-flex items-center min-h-11 text-sm font-medium transition-colors ${
        (href === "/" ? pathname === "/" : pathname.startsWith(href))
          ? "text-indigo-600 border-b-2 border-indigo-600"
          : "text-gray-500 hover:text-gray-900"
      }`}
    >
      {label}
    </Link>
  ));

  return (
    <nav className="bg-white border-b border-gray-200 lg:sticky lg:top-0 z-50 print:hidden">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between h-16 items-center">
          <div className="flex items-center gap-8">
            <Link href="/" className="flex items-center gap-2 min-h-11">
              <div className="w-8 h-8 bg-indigo-600 rounded-lg flex items-center justify-center">
                <span className="text-white text-sm font-bold">M</span>
              </div>
              <span className="font-semibold text-gray-900 text-sm">
                マーケティングポータル
              </span>
            </Link>
            {accessToken && <div className="hidden lg:flex items-center gap-5">{links}</div>}
          </div>
          <div className="flex items-center gap-3">
            {user ? (
              <>
                {user.picture && (
                  <img
                    src={user.picture}
                    alt=""
                    className="w-8 h-8 rounded-full"
                  />
                )}
                <span className="text-sm text-gray-700 hidden sm:block">
                  {user.name}
                </span>
                <button
                  onClick={signOut}
                  className="shrink-0 whitespace-nowrap px-2 text-sm text-gray-500 hover:text-gray-700 transition-colors"
                >
                  ログアウト
                </button>
              </>
            ) : (
              <button
                onClick={signIn}
                className="inline-flex items-center gap-2 bg-indigo-600 text-white text-sm font-medium px-4 py-2 rounded-lg hover:bg-indigo-700 transition-colors"
              >
                ログイン
              </button>
            )}
          </div>
        </div>
        {accessToken && <div className="flex lg:hidden flex-wrap items-center gap-x-5 pb-2">{links}</div>}
      </div>
    </nav>
  );
}
