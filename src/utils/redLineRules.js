/**
 * SözlükKalkanı — Kişisel & Aile/Profil "Kırmızı Çizgi" Kuralları
 * - Kullanıcının kendi kırmızı çizgi kurallarını localStorage içinde saklar
 * - 4 Hazır Aile/Profil Seti: Öğrenci, Kiracı, Freelancer, Abonelik Avcısı
 * - JSON ile dışa aktarım ve aile/arkadaşla paylaşım desteği
 */

export const REDLINES_STORAGE_KEY = 'sozluk_kalkani_redlines_v2';

export const DEFAULT_REDLINE_RULES = [
  {
    id: 'rl_penalty_3m',
    label: '3+ aylık ceza veya kalan ayların tahsili yasak',
    type: 'builtin',
    enabled: true,
    match: (finding) =>
      finding.category === 'penalty' &&
      /([3-9]|\d{2,})\s*aylık|kalan\s+(?:ayların|taksitlerin)/i.test(finding.originalSentence),
  },
  {
    id: 'rl_no_auto_renewal',
    label: 'Otomatik yenileme olmasın',
    type: 'builtin',
    enabled: false,
    match: (finding) => finding.category === 'renewal',
  },
  {
    id: 'rl_no_unilateral',
    label: 'Tek taraflı artış veya şart değişikliği yasak',
    type: 'builtin',
    enabled: false,
    match: (finding) => finding.category === 'unilateral',
  },
  {
    id: 'rl_no_third_party',
    label: 'Üçüncü taraf veri paylaşımı yasak',
    type: 'builtin',
    enabled: false,
    match: (finding) => finding.category === 'privacy',
  },
];

export const FAMILY_REDLINE_PRESETS = [
  {
    id: 'student',
    name: 'Öğrenci',
    description: 'Yurt, kurs, burs ve staj sözleşmelerinde erken ayrılma ve devamsızlık koruması',
    enabledBuiltins: ['rl_penalty_3m', 'rl_no_auto_renewal'],
    customKeywords: [
      { keyword: 'devamsızlık', label: 'Devamsızlık nedeniyle ücret yanması yasak' },
      { keyword: 'eğitim tazminatı', label: 'Eğitim / burs geri ödeme tazminatı yasak' },
    ],
  },
  {
    id: 'tenant',
    name: 'Kiracı',
    description: 'Kira sözleşmelerinde depozito yanması, noter şartı ve sınırsız zam koruması',
    enabledBuiltins: ['rl_penalty_3m', 'rl_no_unilateral'],
    customKeywords: [
      { keyword: 'depozito', label: 'Depozito iade edilmemesi yasak' },
      { keyword: 'noter', label: 'Noter şartlı fesih / ihbar istemiyorum' },
    ],
  },
  {
    id: 'freelancer',
    name: 'Freelancer',
    description: 'Rekabet yasağı, mesai dışı fikri mülkiyet devri ve zorunlu tahkim koruması',
    enabledBuiltins: ['rl_no_unilateral'],
    customKeywords: [
      { keyword: 'rekabet yasağı', label: 'Rekabet yasağı istemiyorum' },
      { keyword: 'mesai dışı', label: 'Mesai dışı kişisel projeler devredilemez' },
      { keyword: 'fikri mülkiyet', label: 'Geniş fikri mülkiyet devri yasak' },
    ],
  },
  {
    id: 'sub_hunter',
    name: 'Abonelik Avcısı',
    description: 'Otomatik yenileme, ücretsiz deneme tuzağı, kampanya bozulma ve reklam paylaşımı koruması',
    enabledBuiltins: ['rl_no_auto_renewal', 'rl_no_third_party'],
    customKeywords: [
      { keyword: 'ücretsiz deneme', label: 'Deneme sonrası otomatik tahsilat yasak' },
      { keyword: 'kampanya bozulma', label: 'Kampanya bozulma cezası istemiyorum' },
    ],
  },
];

export function applyFamilyRedLinePreset(presetId, currentRules = []) {
  const preset = FAMILY_REDLINE_PRESETS.find((p) => p.id === presetId);
  if (!preset) return currentRules;

  const enabledSet = new Set(preset.enabledBuiltins);
  const builtins = DEFAULT_REDLINE_RULES.map(({ id, label, type }) => ({
    id,
    label,
    type,
    enabled: enabledSet.has(id),
  }));

  const existingCustoms = (currentRules || []).filter((r) => r.type === 'custom');
  const existingKwSet = new Set(existingCustoms.map((r) => r.keyword.toLocaleLowerCase('tr-TR')));

  const presetCustoms = preset.customKeywords
    .filter((ck) => !existingKwSet.has(ck.keyword.toLocaleLowerCase('tr-TR')))
    .map((ck, idx) => ({
      id: `rl_preset_${preset.id}_${idx}`,
      label: ck.label,
      keyword: ck.keyword,
      type: 'custom',
      enabled: true,
    }));

  // Mevcut aynı keyword'leri de aktif et
  const presetKwSet = new Set(preset.customKeywords.map((ck) => ck.keyword.toLocaleLowerCase('tr-TR')));
  const updatedExisting = existingCustoms.map((r) =>
    presetKwSet.has(r.keyword.toLocaleLowerCase('tr-TR')) ? { ...r, enabled: true } : r
  );

  return [...builtins, ...updatedExisting, ...presetCustoms];
}

export function loadRedLineRules(storage = globalThis?.localStorage) {
  const defaults = DEFAULT_REDLINE_RULES.map(({ id, label, type, enabled }) => ({
    id,
    label,
    type,
    enabled,
  }));

  try {
    if (!storage) return defaults;
    const raw = storage.getItem(REDLINES_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return defaults;

    const enabledMap = new Map(parsed.map((r) => [r.id, Boolean(r.enabled)]));
    const mergedBuiltins = defaults.map((d) => ({
      ...d,
      enabled: enabledMap.has(d.id) ? enabledMap.get(d.id) : d.enabled,
    }));
    const customRules = parsed
      .filter((r) => r && r.type === 'custom' && typeof r.keyword === 'string' && r.keyword.trim())
      .map((r) => ({
        id: r.id || `rl_custom_${Date.now()}`,
        label: r.label || `"${r.keyword.trim()}" geçmesin`,
        keyword: r.keyword.trim(),
        type: 'custom',
        enabled: r.enabled !== false,
      }));

    return [...mergedBuiltins, ...customRules];
  } catch {
    return defaults;
  }
}

export function saveRedLineRules(rules, storage = globalThis?.localStorage) {
  try {
    if (!storage) return false;
    storage.setItem(REDLINES_STORAGE_KEY, JSON.stringify(rules));
    return true;
  } catch {
    return false;
  }
}

export function createCustomRedLine(keyword, label) {
  const cleanKw = String(keyword || '').trim();
  if (cleanKw.length < 2) return null;
  return {
    id: `rl_custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    label: (label || '').trim() || `"${cleanKw}" ifadesi yasak`,
    keyword: cleanKw,
    type: 'custom',
    enabled: true,
  };
}

export function exportRedLinesJson(rules = []) {
  return JSON.stringify(
    {
      schema: 'sozluk-kalkani-redlines/v1',
      exportedAt: new Date().toISOString(),
      rules: rules.map(({ id, label, type, enabled, keyword }) => ({
        id,
        label,
        type,
        enabled: Boolean(enabled),
        ...(keyword ? { keyword } : {}),
      })),
    },
    null,
    2
  );
}

export function importRedLinesJson(jsonStr) {
  try {
    const parsed = JSON.parse(jsonStr);
    const list = Array.isArray(parsed) ? parsed : parsed?.rules;
    if (!Array.isArray(list)) {
      return { ok: false, error: 'Geçersiz kırmızı çizgi JSON biçimi.' };
    }
    const enabledMap = new Map(list.map((r) => [r?.id, Boolean(r?.enabled)]));
    const builtins = DEFAULT_REDLINE_RULES.map(({ id, label, type, enabled }) => ({
      id,
      label,
      type,
      enabled: enabledMap.has(id) ? enabledMap.get(id) : enabled,
    }));
    const customs = list
      .filter((r) => r && r.type === 'custom' && typeof r.keyword === 'string' && r.keyword.trim().length >= 2)
      .map((r, i) => ({
        id: r.id || `rl_imp_${Date.now()}_${i}`,
        label: String(r.label || `"${r.keyword.trim()}" ifadesi yasak`).trim(),
        keyword: r.keyword.trim(),
        type: 'custom',
        enabled: r.enabled !== false,
      }));
    return { ok: true, rules: [...builtins, ...customs] };
  } catch {
    return { ok: false, error: 'JSON dosyası okunamadı.' };
  }
}

/**
 * Aktif Kırmızı Çizgi kurallarını analiz sonuçlarına uygular,
 * eşleşen maddelere `isRedLine: true` ve `matchedRedLines` ekler, sıralamada öne çıkarır.
 */
export function applyRedLinesToFindings(findings = [], rules = []) {
  const activeRules = (rules || []).filter((r) => r && r.enabled);
  if (activeRules.length === 0) {
    return findings.map((f) => ({ ...f, isRedLine: false, matchedRedLines: [] }));
  }

  const builtinMatcherMap = new Map(DEFAULT_REDLINE_RULES.map((b) => [b.id, b.match]));

  const tagged = findings.map((finding) => {
    const matched = [];
    const sentenceLower = (finding.originalSentence || '').toLocaleLowerCase('tr-TR');

    for (const rule of activeRules) {
      if (rule.type === 'builtin') {
        const fn = builtinMatcherMap.get(rule.id);
        if (fn && fn(finding)) matched.push(rule.label);
      } else if (rule.type === 'custom' && rule.keyword) {
        if (sentenceLower.includes(rule.keyword.toLocaleLowerCase('tr-TR'))) {
          matched.push(rule.label);
        }
      }
    }

    return {
      ...finding,
      isRedLine: matched.length > 0,
      matchedRedLines: matched,
    };
  });

  return tagged.sort((a, b) => {
    if (a.isRedLine !== b.isRedLine) return a.isRedLine ? -1 : 1;
    if (a.severity !== b.severity) return a.severity === 'high' ? -1 : 1;
    return (a.start ?? 0) - (b.start ?? 0);
  });
}
