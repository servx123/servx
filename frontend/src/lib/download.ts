import { TOKEN_KEY } from '@/lib/api';

// Downloads a CSV from the API. The token goes in a header, so this uses fetch rather than a plain link.
export async function downloadCsv(path: string, filename: string, token?: string) {
  const base = process.env.NEXT_PUBLIC_API_URL ?? '';
  const bearer = token ?? localStorage.getItem(TOKEN_KEY);
  const res = await fetch(`${base}${path}`, {
    headers: bearer ? { Authorization: `Bearer ${bearer}` } : {},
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
