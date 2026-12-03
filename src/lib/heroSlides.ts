import { HeroMotionStyle, HeroSlide, SystemSettings } from '../types/spm';

export const DEFAULT_HERO_SLIDES: HeroSlide[] = [
  {
    id: 'hero-1',
    imageUrl: '/src/assets/images/regenerated_image_1795419075596.png',
    caption: 'Musyawarah kerja & perwakilan pekerja lintas 24 departemen SPM Farmasi',
    alt: 'Perwakilan pekerja farmasi dan anggota SPM Farmasi dalam musyawarah kerja',
    orderIndex: 1,
  },
  {
    id: 'hero-2',
    imageUrl: '/src/assets/images/spm_hero_pharma_union_1795078412935.jpg',
    caption: 'Solidaritas pekerja industri manufaktur & laboratorium mutu farmasi',
    alt: 'Pekerja industri farmasi dan anggota serikat di area operasional',
    orderIndex: 2,
  },
  {
    id: 'hero-3',
    imageUrl: '/src/assets/images/spm_negotiation_meeting_1795078412688.jpg',
    caption: 'Dialog bipartit & perundingan Perjanjian Kerja Bersama (PKB) yang bermartabat',
    alt: 'Suasana perundingan bipartit pengurus SPM Farmasi dan manajemen',
    orderIndex: 3,
  },
  {
    id: 'hero-4',
    imageUrl: '/src/assets/images/spm_training_workshop_1795078413124.jpg',
    caption: 'Pendidikan hukum ketenagakerjaan, K3 CPOB, dan advokasi anggota',
    alt: 'Pelatihan hukum ketenagakerjaan dan keselamatan kerja bagi anggota SPM Farmasi',
    orderIndex: 4,
  },
];

export const HERO_MOTION_OPTIONS: {
  value: HeroMotionStyle;
  label: string;
  description: string;
}[] = [
  {
    value: 'kenburns',
    label: 'Ken Burns (Gerak Halus + Zoom)',
    description: 'Foto bergerak perlahan dengan perbesaran lembut dan transisi halus.',
  },
  {
    value: 'slide',
    label: 'Geser Horizontal (Slide)',
    description: 'Pergantian gambar bergeser dari kanan ke kiri secara dinamis.',
  },
  {
    value: 'zoom',
    label: 'Zoom Dinamis',
    description: 'Foto masuk dengan efek fokus mendekat dan perpindahan lembut.',
  },
  {
    value: 'fade',
    label: 'Fade Lembut',
    description: 'Pergantian antar foto secara halus tanpa pergeseran posisi.',
  },
];

export function resolveHeroSettings(settings?: Partial<SystemSettings>): {
  slides: HeroSlide[];
  autoPlay: boolean;
  intervalSec: number;
  motionStyle: HeroMotionStyle;
} {
  const rawSlides = Array.isArray(settings?.heroSlides)
    ? settings!.heroSlides.filter((s) => s && typeof s.imageUrl === 'string' && s.imageUrl.trim())
    : [];
  const slides = rawSlides.length > 0 ? rawSlides : DEFAULT_HERO_SLIDES;
  const autoPlay = settings?.heroAutoPlay !== undefined ? Boolean(settings.heroAutoPlay) : true;
  const rawInterval = Number(settings?.heroIntervalSec ?? 5);
  const intervalSec = Number.isFinite(rawInterval)
    ? Math.min(20, Math.max(3, Math.round(rawInterval)))
    : 5;
  const validMotions: HeroMotionStyle[] = ['kenburns', 'slide', 'zoom', 'fade'];
  const motionStyle: HeroMotionStyle =
    settings?.heroMotionStyle && validMotions.includes(settings.heroMotionStyle)
      ? settings.heroMotionStyle
      : 'kenburns';

  return { slides, autoPlay, intervalSec, motionStyle };
}
