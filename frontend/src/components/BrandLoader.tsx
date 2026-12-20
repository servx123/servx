'use client';

import { useEffect, useState } from 'react';

// Full-screen ServX loading animation. Uses the mobile video on narrow
// screens and the desktop video on wider screens, so staff on a phone and
// guests on a phone both see the portrait version.
export function BrandLoader({ className = '' }: { className?: string }) {
  const [mobile, setMobile] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)');
    const update = () => setMobile(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  return (
    <div
      role="status"
      aria-label="Loading"
      className={`flex min-h-dvh items-center justify-center bg-[#4b0f1e] ${className}`}
    >
      <video
        key={mobile ? 'mobile' : 'desktop'}
        src={mobile ? '/brand/loading-mobile.mp4' : '/brand/loading-desktop.mp4'}
        autoPlay
        loop
        muted
        playsInline
        className={mobile ? 'h-auto w-[70vw] max-w-[320px]' : 'h-auto w-[60vw] max-w-[640px]'}
      />
    </div>
  );
}
