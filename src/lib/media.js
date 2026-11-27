/** Resolve stored artwork paths (e.g. /uploads/…) for <img>/<a> src. */
export function mediaUrl(url) {
  if (!url) return '';
  if (/^(data:|blob:|https?:)/i.test(url)) return url;
  const api = import.meta.env.VITE_API_URL || '';
  if (/^https?:/i.test(api)) {
    const origin = api.replace(/\/api\/?$/, '');
    return `${origin}${url.startsWith('/') ? url : `/${url}`}`;
  }
  return url.startsWith('/') ? url : `/${url}`;
}
