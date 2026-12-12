import type { MetadataRoute } from 'next';

// Web app manifest: lets staff add ServX to their phone's home screen.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'ServX',
    short_name: 'ServX',
    description: 'Restaurant customer engagement',
    start_url: '/login',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#4b0f1e',
    theme_color: '#4b0f1e',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
