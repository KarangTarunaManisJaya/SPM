import { assetUrl } from './assetUrl';

export const DEFAULT_BRAND_LOGO_URL = '/assets/aistudio/srm_b437dc58.jpg';

export function resolveBrandLogoUrl(rawLogoUrl?: string | null): string {
  const cleaned = typeof rawLogoUrl === 'string' ? rawLogoUrl.trim() : '';
  if (!cleaned) {
    return assetUrl(DEFAULT_BRAND_LOGO_URL);
  }
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(cleaned)) {
    return cleaned;
  }
  if (/^https?:\/\//i.test(cleaned) && cleaned.length <= 2048) {
    return cleaned;
  }
  if ((cleaned.startsWith('/') && !cleaned.startsWith('//')) || cleaned.startsWith('./')) {
    return assetUrl(cleaned);
  }
  return assetUrl(DEFAULT_BRAND_LOGO_URL);
}
