// One app for every table. The install is a single ServX customer app,
// not one shortcut per table. Guests land on /app, which opens their last table.
export function GET() {
  const icon = (src: string, purpose = 'any') => ({ src, sizes: src.includes('192') ? '192x192' : '512x512', type: 'image/png', purpose });
  const manifest = {
    id: '/app',
    name: 'ServX',
    short_name: 'ServX',
    description: 'Order from your table, call your waiter, pay your bill and leave feedback.',
    start_url: '/app',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#4b0f1e',
    theme_color: '#4b0f1e',
    icons: [icon('/icons/icon-192.png'), icon('/icons/icon-512.png'), icon('/icons/icon-maskable-512.png', 'maskable')],
    shortcuts: [
      { name: 'Menu', short_name: 'Menu', url: '/menu', icons: [icon('/icons/icon-192.png')] },
      { name: 'Call waiter', short_name: 'Waiter', url: '/assist', icons: [icon('/icons/icon-192.png')] },
      { name: 'My bill', short_name: 'Bill', url: '/bill', icons: [icon('/icons/icon-192.png')] },
    ],
  };
  return new Response(JSON.stringify(manifest), {
    headers: { 'Content-Type': 'application/manifest+json', 'Cache-Control': 'no-store' },
  });
}
