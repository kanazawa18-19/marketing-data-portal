"use client";

// 読み込みに失敗したときの表示。0件と取り違えないようにする
export default function LoadError({ message, onRetry, onSignIn }: {
  message: string;
  onRetry: () => void;
  onSignIn?: () => void; // ログインの期限切れのときだけ渡す
}) {
  return (
    <div role="alert" className="bg-red-50 border border-red-200 rounded-lg p-4 text-sm text-red-700 space-y-2">
      <p>{message}</p>
      <button
        onClick={onSignIn ?? onRetry}
        className="bg-indigo-600 text-white font-medium px-4 py-2 rounded-lg hover:bg-indigo-700"
      >
        {onSignIn ? "ログインし直す" : "もう一度読み込む"}
      </button>
    </div>
  );
}
