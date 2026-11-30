export function assetUrl(path: string): string {
  if (!path) return path;
  if (/^(https?:|data:|blob:)/i.test(path)) return path;
  const base = import.meta.env.BASE_URL || '/';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  const cleanPath = path.replace(/^\/+/, '');
  return `${normalizedBase}${cleanPath}`;
}

export function safeHrefUrl(raw?: string): string {
  if (typeof raw !== 'string') return '#';
  const trimmed = raw.trim();
  if (!trimmed) return '#';
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return assetUrl(trimmed);
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (
    /^data:(image\/(png|jpeg|jpg|webp|gif)|application\/(pdf|msword|vnd\.openxmlformats-officedocument\.[^;]+|vnd\.ms-excel|vnd\.ms-powerpoint|octet-stream)|text\/(plain|csv));base64,[A-Za-z0-9+/=]+$/i.test(
      trimmed
    ) ||
    /^data:text\/(plain|csv);charset=utf-8,/i.test(trimmed)
  ) {
    return trimmed;
  }
  return '#';
}

