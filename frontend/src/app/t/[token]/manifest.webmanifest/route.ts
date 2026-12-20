// Install manifest for a table's QR page. The installed app opens straight back to that table.
export async function GET(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return Response.json(
    {
      name: 'ServX',
      short_name: 'ServX',
      description: 'Menu, service and rewards at your table',
      start_url: `/t/${encodeURIComponent(token)}`,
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
    },
    { headers: { 'Content-Type': 'application/manifest+json' } },
  );
}
