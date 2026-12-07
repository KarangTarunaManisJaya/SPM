const BUNDLED_SRC_IMAGES = import.meta.glob<string>('/src/assets/images/*', {
  eager: true,
  import: 'default',
});

export function assetUrl(path: string): string {
  if (!path) return path;
  if (/^(https?:|data:|blob:)/i.test(path)) return path;
  const normalizedSrcKey = `/${path.replace(/^\.?\//, '').replace(/^\/+/, '')}`;
  if (BUNDLED_SRC_IMAGES[normalizedSrcKey]) {
    return BUNDLED_SRC_IMAGES[normalizedSrcKey];
  }
  const base = import.meta.env.BASE_URL || '/';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  const cleanPath = path.replace(/^\/+/, '');
  return `${normalizedBase}${cleanPath}`;
}

export function safeHrefUrl(raw?: string): string {
  if (typeof raw !== 'string') return '#';
  const trimmed = raw.trim();
  if (!trimmed) return '#';
  if (trimmed.startsWith('/api/')) {
    return trimmed.length <= 2048 ? trimmed : '#';
  }
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed.length <= 2048 ? assetUrl(trimmed) : '#';
  }
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed.length <= 2048 ? trimmed : '#';
  }
  if (
    trimmed.length <= 5_000_000 &&
    (/^data:(image\/(png|jpeg|jpg|webp|gif)|application\/(pdf|msword|vnd\.openxmlformats-officedocument\.[^;]+|vnd\.ms-excel|vnd\.ms-powerpoint)|text\/(plain|csv));base64,[A-Za-z0-9+/=]+$/i.test(
      trimmed
    ) ||
      /^data:text\/(plain|csv);charset=utf-8,/i.test(trimmed))
  ) {
    return trimmed;
  }
  return '#';
}

export function safeImageUrl(raw?: string): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed.length <= 2048 ? assetUrl(trimmed) : '';
  }
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed.length <= 2048 ? trimmed : '';
  }
  if (
    trimmed.length <= 5_000_000 &&
    /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)
  ) {
    return trimmed;
  }
  return '';
}

