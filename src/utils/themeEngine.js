/**
 * SözlükKalkanı — Tema Motoru & Kalıcılık Katmanı
 * - Siyah (Koyu) ve Beyaz (Açık) iki ana tema modu
 * - 4 hazır profil: Gece Kalkanı, Kağıt Okuyucu, Yüksek Kontrast, Zümrüt Odak
 * - Tam özelleştirme: vurgu rengi, arka plan, yüzey, ikincil panel, metin,
 *   radius, kenarlık kalınlığı, yoğunluk (compact/comfortable), yazı tipi, boyut ölçeği (%90-%125)
 * - localStorage kalıcılığı + JSON içe/dışa aktarma
 */

export const THEME_STORAGE_KEY = 'sozluk_kalkani_theme_v2';

export const ACCENT_PALETTES = [
  { id: 'corporate-blue', label: 'Kurumsal Mavi', value: '#2B6CB0', soft: '#7AA2C9' },
  { id: 'indigo', label: 'Gece İndigo', value: '#4F46E5', soft: '#8B93F8' },
  { id: 'emerald', label: 'Zümrüt', value: '#0F8B6D', soft: '#5FB38B' },
  { id: 'teal', label: 'Okyanus', value: '#0E7490', soft: '#56B6C2' },
  { id: 'amber', label: 'Kehribar', value: '#B45309', soft: '#D6A84F' },
  { id: 'coral', label: 'Mercan', value: '#BE3F4D', soft: '#E06C75' },
];

export const FONT_FAMILIES = [
  {
    id: 'inter',
    label: 'Inter (Modern)',
    stack: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
  },
  {
    id: 'system',
    label: 'Sistem Yazı Tipi',
    stack: "system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
  },
  {
    id: 'serif',
    label: 'Okuma (Serif)',
    stack: "'Georgia', 'Cambria', 'Times New Roman', serif",
  },
  {
    id: 'mono',
    label: 'Teknik (Monospace)',
    stack: "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
  },
];

export const THEME_PRESETS = {
  nightShield: {
    id: 'nightShield',
    name: 'Gece Kalkanı',
    description: 'Sakin, göz yormayan varsayılan koyu mod',
    mode: 'dark',
    accent: '#2B6CB0',
    accentSoft: '#7AA2C9',
    bg: '#0E1117',
    surface: '#151B24',
    surfaceSecondary: '#11161F',
    text: '#D6DCE5',
    radius: 'md', // 'sm' | 'md' | 'lg'
    borderWidth: '1px', // '1px' | '1.5px' | '2px'
    density: 'comfortable', // 'compact' | 'comfortable'
    fontFamily: 'inter',
    fontScale: 100, // 90..125
    dyslexiaFriendly: false,
  },
  paperReader: {
    id: 'paperReader',
    name: 'Kağıt Okuyucu',
    description: 'Yüksek okunabilirlikli ferah beyaz mod',
    mode: 'light',
    accent: '#1D4ED8',
    accentSoft: '#2563EB',
    bg: '#F4F6F9',
    surface: '#FFFFFF',
    surfaceSecondary: '#E9EEF5',
    text: '#161F2C',
    radius: 'md',
    borderWidth: '1px',
    density: 'comfortable',
    fontFamily: 'inter',
    fontScale: 100,
    dyslexiaFriendly: false,
  },
  highContrast: {
    id: 'highContrast',
    name: 'Yüksek Kontrast',
    description: 'Projektör ve jüri sunumu için keskin kontrast',
    mode: 'dark',
    accent: '#0284C7',
    accentSoft: '#38BDF8',
    bg: '#05070B',
    surface: '#0E131C',
    surfaceSecondary: '#090D14',
    text: '#F1F5F9',
    radius: 'sm',
    borderWidth: '1.5px',
    density: 'comfortable',
    fontFamily: 'inter',
    fontScale: 105,
    dyslexiaFriendly: false,
  },
  emeraldFocus: {
    id: 'emeraldFocus',
    name: 'Zümrüt Odak',
    description: 'Yumuşak grafit üzerine yeşil vurgu',
    mode: 'dark',
    accent: '#0F8B6D',
    accentSoft: '#5FB38B',
    bg: '#0D1214',
    surface: '#141C1F',
    surfaceSecondary: '#10171A',
    text: '#D8E3E1',
    radius: 'lg',
    borderWidth: '1px',
    density: 'comfortable',
    fontFamily: 'inter',
    fontScale: 100,
    dyslexiaFriendly: false,
  },
};

export const DEFAULT_THEME = { ...THEME_PRESETS.nightShield };

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

function safeHex(val, fallback) {
  return typeof val === 'string' && HEX_COLOR_RE.test(val.trim()) ? val.trim() : fallback;
}

/**
 * Verilen tema nesnesini doğrular ve eksik/hatalı alanları güvenli varsayılanlarla tamamlar.
 */
export function normalizeThemeConfig(raw) {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_THEME };
  }

  const mode = raw.mode === 'light' ? 'light' : 'dark';
  const base = mode === 'light' ? THEME_PRESETS.paperReader : THEME_PRESETS.nightShield;

  const radius = ['sm', 'md', 'lg'].includes(raw.radius) ? raw.radius : base.radius;
  const borderWidth = ['1px', '1.5px', '2px'].includes(raw.borderWidth)
    ? raw.borderWidth
    : base.borderWidth;
  const density = ['compact', 'comfortable'].includes(raw.density) ? raw.density : base.density;
  const fontFamily = FONT_FAMILIES.some((f) => f.id === raw.fontFamily)
    ? raw.fontFamily
    : base.fontFamily;

  const numericScale = Number(raw.fontScale);
  const fontScale = Number.isFinite(numericScale)
    ? Math.min(125, Math.max(90, Math.round(numericScale)))
    : base.fontScale;

  const accent = safeHex(raw.accent, base.accent);
  const paletteMatch = ACCENT_PALETTES.find(
    (p) => p.value.toLowerCase() === accent.toLowerCase()
  );
  const accentSoft = safeHex(raw.accentSoft, paletteMatch ? paletteMatch.soft : accent);

  return {
    id: typeof raw.id === 'string' ? raw.id : 'custom',
    name: typeof raw.name === 'string' ? raw.name : mode === 'light' ? 'Özel Açık' : 'Özel Koyu',
    mode,
    accent,
    accentSoft,
    bg: safeHex(raw.bg, base.bg),
    surface: safeHex(raw.surface, base.surface),
    surfaceSecondary: safeHex(raw.surfaceSecondary, base.surfaceSecondary),
    text: safeHex(raw.text, base.text),
    radius,
    borderWidth,
    density,
    fontFamily,
    fontScale,
    dyslexiaFriendly: Boolean(raw.dyslexiaFriendly),
  };
}

/**
 * Siyah <-> Beyaz hızlı geçişinde taban renkleri güvenli biçimde dönüştürürken
 * kullanıcının vurgu, radius, yoğunluk ve yazı tipi tercihlerini korur.
 */
export function switchThemeMode(current, targetMode) {
  const mode = targetMode === 'light' ? 'light' : 'dark';
  const base = mode === 'light' ? THEME_PRESETS.paperReader : THEME_PRESETS.nightShield;
  return normalizeThemeConfig({
    ...current,
    id: 'custom',
    mode,
    bg: base.bg,
    surface: base.surface,
    surfaceSecondary: base.surfaceSecondary,
    text: base.text,
  });
}

export function exportThemeJson(config) {
  const normalized = normalizeThemeConfig(config);
  return JSON.stringify(
    {
      schema: 'sozluk-kalkani-theme/v2',
      exportedAt: new Date().toISOString(),
      theme: normalized,
    },
    null,
    2
  );
}

export function importThemeJson(jsonString) {
  try {
    const parsed = JSON.parse(jsonString);
    const candidate = parsed?.theme && typeof parsed.theme === 'object' ? parsed.theme : parsed;
    if (!candidate || typeof candidate !== 'object') {
      return { ok: false, error: 'Geçersiz tema JSON yapısı.' };
    }
    return { ok: true, theme: normalizeThemeConfig(candidate) };
  } catch {
    return { ok: false, error: 'JSON ayrıştırılamadı; geçerli bir tema dosyası seçin.' };
  }
}

export function loadThemeFromStorage(storage = globalThis?.localStorage) {
  try {
    if (!storage) return { ...DEFAULT_THEME };
    const raw = storage.getItem(THEME_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_THEME };
    return normalizeThemeConfig(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_THEME };
  }
}

export function saveThemeToStorage(config, storage = globalThis?.localStorage) {
  try {
    if (!storage) return false;
    storage.setItem(THEME_STORAGE_KEY, JSON.stringify(normalizeThemeConfig(config)));
    return true;
  } catch {
    return false;
  }
}

const RADIUS_MAP = {
  sm: { card: '7px', control: '5px', pill: '9999px' },
  md: { card: '12px', control: '8px', pill: '9999px' },
  lg: { card: '18px', control: '12px', pill: '9999px' },
};

const DENSITY_MAP = {
  compact: { cardPad: '14px', panelPad: '14px', gap: '12px' },
  comfortable: { cardPad: '20px', panelPad: '20px', gap: '16px' },
};

/**
 * Tema ayarlarını CSS değişkenleri olarak belge köküne (document.documentElement) uygular.
 */
export function applyThemeToDocument(config, doc = globalThis?.document) {
  if (!doc || !doc.documentElement) return;
  const c = normalizeThemeConfig(config);
  const root = doc.documentElement;
  const isLight = c.mode === 'light';

  root.dataset.theme = c.mode;
  root.dataset.density = c.density;
  root.dataset.dyslexia = c.dyslexiaFriendly ? 'on' : 'off';
  root.classList.toggle('dark', !isLight);

  const fontObj = FONT_FAMILIES.find((f) => f.id === c.fontFamily) || FONT_FAMILIES[0];
  const radii = RADIUS_MAP[c.radius] || RADIUS_MAP.md;
  const density = DENSITY_MAP[c.density] || DENSITY_MAP.comfortable;

  const vars = {
    '--sk-bg': c.bg,
    '--sk-surface': c.surface,
    '--sk-surface-2': c.surfaceSecondary,
    '--sk-hover': isLight ? '#E2E8F0' : '#1B2433',
    '--sk-border': isLight ? '#D4DCE7' : '#232C3B',
    '--sk-border-strong': isLight ? '#B3C0D2' : '#324056',
    '--sk-text': c.text,
    '--sk-text-strong': isLight ? '#0B1220' : '#E8EEF5',
    '--sk-muted': isLight ? '#4A586B' : '#8B95A5',
    '--sk-dim': isLight ? '#64748B' : '#667285',
    '--sk-accent': c.accent,
    '--sk-accent-soft': isLight ? c.accent : c.accentSoft,
    '--sk-red': isLight ? '#B91C1C' : '#E06C75',
    '--sk-red-bg': isLight ? 'rgba(185, 28, 28, 0.11)' : 'rgba(224, 108, 117, 0.10)',
    '--sk-red-border': isLight ? 'rgba(185, 28, 28, 0.32)' : 'rgba(224, 108, 117, 0.26)',
    '--sk-amber': isLight ? '#A16207' : '#D6A84F',
    '--sk-amber-bg': isLight ? 'rgba(161, 98, 7, 0.11)' : 'rgba(214, 168, 79, 0.10)',
    '--sk-amber-border': isLight ? 'rgba(161, 98, 7, 0.32)' : 'rgba(214, 168, 79, 0.26)',
    '--sk-green': isLight ? '#0F766E' : '#5FB38B',
    '--sk-green-bg': isLight ? 'rgba(15, 118, 110, 0.11)' : 'rgba(95, 179, 139, 0.10)',
    '--sk-green-border': isLight ? 'rgba(15, 118, 110, 0.32)' : 'rgba(95, 179, 139, 0.26)',
    '--sk-radius': radii.card,
    '--sk-radius-sm': radii.control,
    '--sk-border-w': c.borderWidth,
    '--sk-pad-card': density.cardPad,
    '--sk-pad-panel': density.panelPad,
    '--sk-gap': density.gap,
    '--sk-font': fontObj.stack,
    '--sk-scale': `${c.fontScale}%`,
  };

  Object.entries(vars).forEach(([k, v]) => root.style.setProperty(k, v));
  root.style.fontSize = `${(c.fontScale / 100) * 16}px`;
}
