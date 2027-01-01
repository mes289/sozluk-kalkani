/**
 * SözlükKalkanı — Çevrimdışı Kural Paketi Kontrolü
 * - Gömülü yerel kural setinin sürümünü, özetini ve bütünlüğünü sunar
 * - İsteğe bağlı yerel yedek (JSON dışa aktarma) ve özel ek anahtar kelime paketi içe aktarma
 */

export const RULE_PACK_STORAGE_KEY = 'sozluk_kalkani_custom_rulepack_v2';

export const BUILTIN_RULE_PACK = {
  id: 'sozluk-kalkani-tr-core',
  name: 'Türkçe Sözleşme Ön Kontrol Çekirdeği',
  version: '2.5.0',
  updatedAt: '2027-01-01',
  offlineReady: true,
  categories: [
    'Tek Taraflı Yetki',
    'Cezai Şart / Cayma',
    'Otomatik Yenileme',
    'Veri Paylaşımı',
    'Yetki / Tahkim & Sorumluluk',
  ],
  vaguePatternCount: 14,
  negationGuardCount: 35,
  customRiskKeywords: [],
};

export function validateRulePackJson(jsonText) {
  try {
    const parsed = JSON.parse(jsonText);
    const pack = parsed?.rulePack || parsed;
    if (!pack || typeof pack !== 'object') {
      return { ok: false, error: 'Geçersiz kural paketi JSON formatı.' };
    }
    if (typeof pack.version !== 'string' || !pack.version.trim()) {
      return { ok: false, error: 'Kural paketinde geçerli bir "version" alanı bulunmalıdır.' };
    }
    const keywords = Array.isArray(pack.customRiskKeywords)
      ? pack.customRiskKeywords
          .filter((item) => item && typeof item.phrase === 'string' && item.phrase.trim().length >= 3)
          .map((item) => ({
            phrase: item.phrase.trim(),
            category: ['unilateral', 'penalty', 'renewal', 'privacy', 'jurisdiction'].includes(
              item.category
            )
              ? item.category
              : 'unilateral',
            severity: item.severity === 'medium' ? 'medium' : 'high',
            explanation:
              typeof item.explanation === 'string' && item.explanation.trim()
                ? item.explanation.trim()
                : 'Özel kural paketi tarafından işaretlenen riskli ifade.',
          }))
      : [];

    return {
      ok: true,
      rulePack: {
        ...BUILTIN_RULE_PACK,
        name: typeof pack.name === 'string' && pack.name.trim() ? pack.name.trim() : BUILTIN_RULE_PACK.name,
        version: pack.version.trim(),
        updatedAt: typeof pack.updatedAt === 'string' ? pack.updatedAt : new Date().toISOString().slice(0, 10),
        customRiskKeywords: keywords,
      },
    };
  } catch {
    return { ok: false, error: 'JSON okunamadı; geçerli bir yerel kural paketi dosyası seçin.' };
  }
}

export function loadActiveRulePack(storage = globalThis?.localStorage) {
  try {
    if (!storage) return { ...BUILTIN_RULE_PACK };
    const raw = storage.getItem(RULE_PACK_STORAGE_KEY);
    if (!raw) return { ...BUILTIN_RULE_PACK };
    const res = validateRulePackJson(raw);
    return res.ok ? res.rulePack : { ...BUILTIN_RULE_PACK };
  } catch {
    return { ...BUILTIN_RULE_PACK };
  }
}

export function saveCustomRulePack(rulePack, storage = globalThis?.localStorage) {
  try {
    if (!storage) return false;
    storage.setItem(RULE_PACK_STORAGE_KEY, JSON.stringify(rulePack));
    return true;
  } catch {
    return false;
  }
}

export function resetRulePack(storage = globalThis?.localStorage) {
  try {
    if (storage) storage.removeItem(RULE_PACK_STORAGE_KEY);
  } catch {
    // Sessiz geç
  }
  return { ...BUILTIN_RULE_PACK };
}

export function exportRulePackJson(pack = BUILTIN_RULE_PACK) {
  return JSON.stringify(
    {
      schema: 'sozluk-kalkani-rulepack/v2',
      exportedAt: new Date().toISOString(),
      rulePack: pack,
    },
    null,
    2
  );
}
