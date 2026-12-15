import type { ColorThemeId } from '../types/nexus';

export interface ThemePaletteTokens {
  bg: string;
  surface: string;
  surfaceSubtle: string;
  border: string;
  text: string;
  muted: string;
  accent: string;
  accentHover: string;
  accentContrast: string;
  accentSoft: string;
  rose: string;
  heatmap1Bg: string;
  heatmap1Border: string;
  heatmap2Bg: string;
  heatmap2Border: string;
  heatmap3Bg: string;
  heatmap3Border: string;
  heatmap3Text: string;
  heatmap4Bg: string;
  heatmap4Border: string;
  heatmap4Text: string;
}

export interface NexusThemeDefinition {
  id: ColorThemeId;
  name: string;
  subtitle: string;
  description: string;
  swatches: [string, string, string, string];
  light: ThemePaletteTokens;
  dark: ThemePaletteTokens;
}

export const DEFAULT_COLOR_THEME_ID: ColorThemeId = 'burgundy_ivory';

export const NEXUS_THEMES: Record<ColorThemeId, NexusThemeDefinition> = {
  burgundy_ivory: {
    id: 'burgundy_ivory',
    name: 'Burgundy & Ivory',
    subtitle: 'Signature NEXUS',
    description: 'Deep burgundy, warm ivory, champagne sand, and subtle espresso tones.',
    swatches: ['#641F35', '#F7F1E8', '#E9D9C7', '#332823'],
    light: {
      bg: '#F7F1E8',
      surface: '#FFFDF9',
      surfaceSubtle: '#EFE4D6',
      border: '#E9D9C7',
      text: '#332823',
      muted: '#88776E',
      accent: '#641F35',
      accentHover: '#52182B',
      accentContrast: '#FFFDF9',
      accentSoft: '#8B4052',
      rose: '#B77B80',
      heatmap1Bg: '#E9D9C7',
      heatmap1Border: '#D8C1AA',
      heatmap2Bg: 'rgba(183, 123, 128, 0.65)',
      heatmap2Border: 'rgba(183, 123, 128, 0.85)',
      heatmap3Bg: '#8B4052',
      heatmap3Border: '#8B4052',
      heatmap3Text: '#FFFDF9',
      heatmap4Bg: '#641F35',
      heatmap4Border: '#641F35',
      heatmap4Text: '#FFFDF9',
    },
    dark: {
      bg: '#161110',
      surface: '#1F1816',
      surfaceSubtle: '#2C221E',
      border: '#352925',
      text: '#F7F1E8',
      muted: '#B5A49B',
      accent: '#641F35',
      accentHover: '#7B2843',
      accentContrast: '#FFFDF9',
      accentSoft: '#B77B80',
      rose: '#B77B80',
      heatmap1Bg: '#492530',
      heatmap1Border: '#643240',
      heatmap2Bg: '#733245',
      heatmap2Border: '#8B4052',
      heatmap3Bg: '#8B4052',
      heatmap3Border: '#8B4052',
      heatmap3Text: '#FFFDF9',
      heatmap4Bg: '#B77B80',
      heatmap4Border: '#B77B80',
      heatmap4Text: '#161110',
    },
  },
  monochrome: {
    id: 'monochrome',
    name: 'Monochrome',
    subtitle: 'Architectural Gray',
    description: 'Crisp white, charcoal ink, pure obsidian, and balanced neutral grays.',
    swatches: ['#18181B', '#F3F4F6', '#D1D5DB', '#52525B'],
    light: {
      bg: '#F3F4F6',
      surface: '#FFFFFF',
      surfaceSubtle: '#E5E7EB',
      border: '#D1D5DB',
      text: '#111827',
      muted: '#6B7280',
      accent: '#18181B',
      accentHover: '#27272A',
      accentContrast: '#FAFAFA',
      accentSoft: '#3F3F46',
      rose: '#71717A',
      heatmap1Bg: '#E4E4E7',
      heatmap1Border: '#D4D4D8',
      heatmap2Bg: '#A1A1AA',
      heatmap2Border: '#71717A',
      heatmap3Bg: '#52525B',
      heatmap3Border: '#52525B',
      heatmap3Text: '#FAFAFA',
      heatmap4Bg: '#18181B',
      heatmap4Border: '#18181B',
      heatmap4Text: '#FAFAFA',
    },
    dark: {
      bg: '#0E0E10',
      surface: '#18181B',
      surfaceSubtle: '#27272A',
      border: '#323238',
      text: '#F4F4F5',
      muted: '#A1A1AA',
      accent: '#F4F4F5',
      accentHover: '#E4E4E7',
      accentContrast: '#111113',
      accentSoft: '#D4D4D8',
      rose: '#A1A1AA',
      heatmap1Bg: '#27272A',
      heatmap1Border: '#3F3F46',
      heatmap2Bg: '#52525B',
      heatmap2Border: '#71717A',
      heatmap3Bg: '#A1A1AA',
      heatmap3Border: '#A1A1AA',
      heatmap3Text: '#111113',
      heatmap4Bg: '#F4F4F5',
      heatmap4Border: '#F4F4F5',
      heatmap4Text: '#111113',
    },
  },
  forest_sage: {
    id: 'forest_sage',
    name: 'Forest & Sage',
    subtitle: 'Botanical Calm',
    description: 'Deep forest green, muted sage, warm cream, and grounded organic neutrals.',
    swatches: ['#234A37', '#F3F5EF', '#D6E0CA', '#1E2A22'],
    light: {
      bg: '#F3F5EF',
      surface: '#FCFDF9',
      surfaceSubtle: '#E4EAD9',
      border: '#D6E0CA',
      text: '#1E2A22',
      muted: '#5E6E61',
      accent: '#234A37',
      accentHover: '#1B3A2B',
      accentContrast: '#F9FBF7',
      accentSoft: '#4B745D',
      rose: '#7EA088',
      heatmap1Bg: '#DCE5D3',
      heatmap1Border: '#C5D3B8',
      heatmap2Bg: 'rgba(126, 160, 136, 0.65)',
      heatmap2Border: '#7EA088',
      heatmap3Bg: '#4B745D',
      heatmap3Border: '#4B745D',
      heatmap3Text: '#F9FBF7',
      heatmap4Bg: '#234A37',
      heatmap4Border: '#234A37',
      heatmap4Text: '#F9FBF7',
    },
    dark: {
      bg: '#101612',
      surface: '#17201A',
      surfaceSubtle: '#222E26',
      border: '#2D3C32',
      text: '#EFF3EB',
      muted: '#A1B3A4',
      accent: '#3E6F55',
      accentHover: '#4C8466',
      accentContrast: '#F9FBF7',
      accentSoft: '#8EB399',
      rose: '#8EB399',
      heatmap1Bg: '#213328',
      heatmap1Border: '#2D4637',
      heatmap2Bg: '#325240',
      heatmap2Border: '#3E6F55',
      heatmap3Bg: '#4B745D',
      heatmap3Border: '#4B745D',
      heatmap3Text: '#F9FBF7',
      heatmap4Bg: '#8EB399',
      heatmap4Border: '#8EB399',
      heatmap4Text: '#101612',
    },
  },
  midnight_blue: {
    id: 'midnight_blue',
    name: 'Midnight Blue',
    subtitle: 'Editorial Slate',
    description: 'Deep oxford navy, muted slate blue, cool ivory, and crisp ink tones.',
    swatches: ['#1B365D', '#F2F4F8', '#D5DCE8', '#162033'],
    light: {
      bg: '#F2F4F8',
      surface: '#FCFDFE',
      surfaceSubtle: '#E4E9F2',
      border: '#D5DCE8',
      text: '#162033',
      muted: '#5D6B82',
      accent: '#1B365D',
      accentHover: '#142947',
      accentContrast: '#FAFBFD',
      accentSoft: '#3C5B87',
      rose: '#7892B5',
      heatmap1Bg: '#DCE3EE',
      heatmap1Border: '#C3CEDF',
      heatmap2Bg: 'rgba(120, 146, 181, 0.65)',
      heatmap2Border: '#7892B5',
      heatmap3Bg: '#3C5B87',
      heatmap3Border: '#3C5B87',
      heatmap3Text: '#FAFBFD',
      heatmap4Bg: '#1B365D',
      heatmap4Border: '#1B365D',
      heatmap4Text: '#FAFBFD',
    },
    dark: {
      bg: '#0E131D',
      surface: '#151D2B',
      surfaceSubtle: '#1E293B',
      border: '#2A384F',
      text: '#F4F6FA',
      muted: '#9AA8BF',
      accent: '#2C5282',
      accentHover: '#37639B',
      accentContrast: '#F8FAFC',
      accentSoft: '#8FB0D9',
      rose: '#8FB0D9',
      heatmap1Bg: '#1C283B',
      heatmap1Border: '#2A3B57',
      heatmap2Bg: '#273E61',
      heatmap2Border: '#3C5B87',
      heatmap3Bg: '#3C5B87',
      heatmap3Border: '#3C5B87',
      heatmap3Text: '#F8FAFC',
      heatmap4Bg: '#8FB0D9',
      heatmap4Border: '#8FB0D9',
      heatmap4Text: '#0E131D',
    },
  },
  mocha_sand: {
    id: 'mocha_sand',
    name: 'Mocha & Sand',
    subtitle: 'Warm Atelier',
    description: 'Roasted mocha brown, warm taupe, linen beige, and soft parchment ivory.',
    swatches: ['#5A3E2B', '#F5EFE7', '#DFD2C0', '#32251C'],
    light: {
      bg: '#F5EFE7',
      surface: '#FDFBF7',
      surfaceSubtle: '#EAE0D2',
      border: '#DFD2C0',
      text: '#32251C',
      muted: '#7B695C',
      accent: '#5A3E2B',
      accentHover: '#483121',
      accentContrast: '#FDFBF7',
      accentSoft: '#7D5B45',
      rose: '#A68973',
      heatmap1Bg: '#E6DACB',
      heatmap1Border: '#D4C3AE',
      heatmap2Bg: 'rgba(166, 137, 115, 0.65)',
      heatmap2Border: '#A68973',
      heatmap3Bg: '#7D5B45',
      heatmap3Border: '#7D5B45',
      heatmap3Text: '#FDFBF7',
      heatmap4Bg: '#5A3E2B',
      heatmap4Border: '#5A3E2B',
      heatmap4Text: '#FDFBF7',
    },
    dark: {
      bg: '#17120E',
      surface: '#211A15',
      surfaceSubtle: '#2E251E',
      border: '#3C3027',
      text: '#F5EFE7',
      muted: '#B5A598',
      accent: '#7A563E',
      accentHover: '#8E664B',
      accentContrast: '#FDFBF7',
      accentSoft: '#C2A38B',
      rose: '#C2A38B',
      heatmap1Bg: '#36281F',
      heatmap1Border: '#4C392C',
      heatmap2Bg: '#5A4131',
      heatmap2Border: '#7A563E',
      heatmap3Bg: '#7D5B45',
      heatmap3Border: '#7D5B45',
      heatmap3Text: '#FDFBF7',
      heatmap4Bg: '#C2A38B',
      heatmap4Border: '#C2A38B',
      heatmap4Text: '#17120E',
    },
  },
};

export const NEXUS_THEME_LIST: NexusThemeDefinition[] = [
  NEXUS_THEMES.burgundy_ivory,
  NEXUS_THEMES.monochrome,
  NEXUS_THEMES.forest_sage,
  NEXUS_THEMES.midnight_blue,
  NEXUS_THEMES.mocha_sand,
];

export function resolveColorThemeId(id: string | undefined | null): ColorThemeId {
  if (id && id in NEXUS_THEMES) {
    return id as ColorThemeId;
  }
  return DEFAULT_COLOR_THEME_ID;
}

export function applyNexusThemeToRoot(
  root: HTMLElement,
  colorThemeId: ColorThemeId | undefined,
  mode: 'light' | 'dark',
  fontFamily: string
): void {
  const resolvedId = resolveColorThemeId(colorThemeId);
  const def = NEXUS_THEMES[resolvedId];
  const palette = mode === 'dark' ? def.dark : def.light;

  if (mode === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
  root.setAttribute('data-color-theme', resolvedId);

  // Core semantic design tokens
  root.style.setProperty('--nexus-bg', palette.bg);
  root.style.setProperty('--nexus-surface', palette.surface);
  root.style.setProperty('--nexus-surface-subtle', palette.surfaceSubtle);
  root.style.setProperty('--nexus-border', palette.border);
  root.style.setProperty('--nexus-text', palette.text);
  root.style.setProperty('--nexus-muted', palette.muted);
  root.style.setProperty('--nexus-accent', palette.accent);
  root.style.setProperty('--nexus-accent-hover', palette.accentHover);
  root.style.setProperty('--nexus-accent-contrast', palette.accentContrast);
  root.style.setProperty('--nexus-accent-soft', palette.accentSoft);
  root.style.setProperty('--nexus-rose', palette.rose);

  // Heatmap semantic tokens
  root.style.setProperty('--nexus-heatmap-1-bg', palette.heatmap1Bg);
  root.style.setProperty('--nexus-heatmap-1-border', palette.heatmap1Border);
  root.style.setProperty('--nexus-heatmap-2-bg', palette.heatmap2Bg);
  root.style.setProperty('--nexus-heatmap-2-border', palette.heatmap2Border);
  root.style.setProperty('--nexus-heatmap-3-bg', palette.heatmap3Bg);
  root.style.setProperty('--nexus-heatmap-3-border', palette.heatmap3Border);
  root.style.setProperty('--nexus-heatmap-3-text', palette.heatmap3Text);
  root.style.setProperty('--nexus-heatmap-4-bg', palette.heatmap4Bg);
  root.style.setProperty('--nexus-heatmap-4-border', palette.heatmap4Border);
  root.style.setProperty('--nexus-heatmap-4-text', palette.heatmap4Text);

  // Legacy token aliases for seamless compatibility
  root.style.setProperty('--nexus-ivory', palette.bg);
  root.style.setProperty('--nexus-cream', palette.surface);
  root.style.setProperty('--nexus-sand', palette.border);
  root.style.setProperty('--nexus-espresso', palette.text);
  root.style.setProperty('--nexus-taupe', palette.muted);

  root.style.setProperty('--nexus-font', `'${fontFamily}', 'DM Sans', sans-serif`);
}
