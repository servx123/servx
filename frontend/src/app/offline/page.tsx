// Shown when the owner's app is opened with no connection. Holds no restaurant data.
export default function OfflinePage() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-2 bg-[#4b0f1e] px-6 text-center text-white">
      <p className="text-lg font-semibold">You&apos;re offline</p>
      <p className="text-sm text-[#f7d6dc]">Reconnect to continue using ServX.</p>
    </main>
  );
}
