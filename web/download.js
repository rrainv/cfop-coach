// Saving a file the server makes. It goes through request(), so a page left behind by a switch or a restore is told so
// instead of saving other data, and the file is saved the way the backup is: a blob behind a link.
import { request } from './net.js';

const fileName = header => {
  const wide = /filename\*=UTF-8''([^;]+)/i.exec(header || '');
  return wide ? decodeURIComponent(wide[1]) : /filename="?([^";]+)"?/i.exec(header || '')?.[1] || 'download';
};

export async function download(url) {
  const r = await request(url);
  if (!r.ok) { const e = await r.json().catch(() => ({})); throw new Error(typeof e.detail === 'string' ? e.detail : `the request failed (${r.status})`); }
  const blob = await r.blob(), a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = fileName(r.headers.get('content-disposition')); a.click();
}
