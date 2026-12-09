'use client';

import { useEffect, useState } from 'react';

type ApiStatus = 'checking' | 'online' | 'offline';

export default function HomePage() {
  const [apiStatus, setApiStatus] = useState<ApiStatus>('checking');

  useEffect(() => {
    fetch(`${process.env.NEXT_PUBLIC_API_URL}/health`)
      .then((res) => setApiStatus(res.ok ? 'online' : 'offline'))
      .catch(() => setApiStatus('offline'));
  }, []);

  const dotColor =
    apiStatus === 'online' ? 'bg-[#e07a94]' : apiStatus === 'offline' ? 'bg-[#dc2626]' : 'bg-[#a18b92]';

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 p-8">
      <div className="sv-promo px-10 py-8 text-center">
        <h1 className="sv-title text-[52px]">
          Serv<span className="text-[#f7d6dc]">X</span>
        </h1>
        <p className="mt-2 text-[#f7d6dc]">The Growth Platform for Cafes &amp; Restaurants</p>
      </div>
      <div className="sv-kpi flex items-center gap-3 px-5 py-2">
        <span className={`h-2.5 w-2.5 rounded-full ${dotColor}`} />
        <span className="text-sm text-[#f7d6dc]">API status: {apiStatus}</span>
      </div>
    </main>
  );
}
