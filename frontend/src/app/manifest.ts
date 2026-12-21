import type { MetadataRoute } from 'next';

// App manifest for owners and staff. Opens the dashboard; anyone not signed in
// is sent to /login by the dashboard layout and returned after sign-in.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/dashboard',
    name: 'ServX',
    short_name: 'ServX',
    description: 'Run your restaurant or cafe: orders, tables, kitchen, menu and customers.',
    start_url: '/dashboard',
    scope: '/',
    display: 'standalone',
    orientation: 'any',
    background_color: '#4b0f1e',
    theme_color: '#4b0f1e',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
