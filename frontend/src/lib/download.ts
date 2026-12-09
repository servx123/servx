// Downloads a CSV from the API. Staff are identified by the session cookie. Guests pass their own token.
export async function downloadCsv(path: string, filename: string, token?: string) {
  const base = process.env.NEXT_PUBLIC_API_URL ?? '';
  const res = await fetch(`${base}${path}`, {
    credentials: 'include',
    headers: {
      'X-Requested-With': 'servx',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });
  if (!res.ok) throw new Error('Could not download the file. Please sign in again.');
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
