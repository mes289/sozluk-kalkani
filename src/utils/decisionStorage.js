/**
 * SözlükKalkanı — Madde Bazlı Kullanıcı Karar Etiketleri & İmza Öncesi Yerel Kanıt Notları
 * - %100 tarayıcı localStorage tabanlı, sunucusuz kalıcılık
 */

export const DECISIONS_STORAGE_KEY = 'sozluk_kalkani_decisions_v2';
export const CHECKLIST_NOTES_STORAGE_KEY = 'sozluk_kalkani_checklist_notes_v2';

export const USER_DECISIONS = [
  { id: 'acceptable', label: 'Kabul Edilebilir', short: 'Kabul', tone: 'green' },
  { id: 'negotiate', label: 'Pazarlık Edilecek', short: 'Pazarlık', tone: 'amber' },
  { id: 'reject', label: 'Reddedilecek', short: 'Red', tone: 'red' },
];

/**
 * Metin için hızlı, deterministik belge anahtarı (FNV-1a 32-bit)
 */
export function computeDocumentKey(text) {
  const s = String(text || '').trim();
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `doc_${(h >>> 0).toString(16)}`;
}

export function loadDocumentDecisions(docKey, storage = globalThis?.localStorage) {
  try {
    if (!storage || !docKey) return {};
    const all = JSON.parse(storage.getItem(DECISIONS_STORAGE_KEY) || '{}');
    return all[docKey] && typeof all[docKey] === 'object' ? all[docKey] : {};
  } catch {
    return {};
  }
}

export function saveDocumentDecisions(docKey, map, storage = globalThis?.localStorage) {
  try {
    if (!storage || !docKey) return false;
    const all = JSON.parse(storage.getItem(DECISIONS_STORAGE_KEY) || '{}');
    all[docKey] = map;
    storage.setItem(DECISIONS_STORAGE_KEY, JSON.stringify(all));
    return true;
  } catch {
    return false;
  }
}

/**
 * Risk maddeleri üzerindeki kullanıcı kararlarını özetler ve imza öncesi hazırlık durumunu döner.
 */
export function summarizeDecisions(findings = [], decisionMap = {}) {
  let acceptableCount = 0;
  let negotiateCount = 0;
  let rejectCount = 0;
  let undecidedCount = 0;

  for (const f of findings) {
    const d = decisionMap[f.id];
    if (d === 'acceptable') acceptableCount += 1;
    else if (d === 'negotiate') negotiateCount += 1;
    else if (d === 'reject') rejectCount += 1;
    else undecidedCount += 1;
  }

  let status = 'ready';
  let message = 'Tüm maddeler incelendi; engelleyici bir karar işareti yok.';

  if (rejectCount > 0) {
    status = 'blocked';
    message = `${rejectCount} madde "Reddedilecek" işaretli — bu maddeler kaldırılmadan imza atmayın.`;
  } else if (negotiateCount > 0) {
    status = 'negotiate';
    message = `${negotiateCount} madde "Pazarlık Edilecek" işaretli — yazılı revize teyidi alın.`;
  } else if (findings.length > 0 && undecidedCount === findings.length) {
    status = 'pending';
    message = 'Riskli maddelere karar etiketi (Kabul / Pazarlık / Red) vererek hazırlık durumunu netleştirin.';
  } else if (undecidedCount > 0) {
    status = 'partial';
    message = `${acceptableCount} madde kabul edildi, ${undecidedCount} madde henüz değerlendirilmedi.`;
  }

  return {
    acceptableCount,
    negotiateCount,
    rejectCount,
    undecidedCount,
    status,
    message,
  };
}

/**
 * İmza Öncesi Kontrol Listesi Yerel Kanıt Notları (tarih damgalı)
 */
export function loadChecklistNotes(docKey, storage = globalThis?.localStorage) {
  try {
    if (!storage || !docKey) return {};
    const all = JSON.parse(storage.getItem(CHECKLIST_NOTES_STORAGE_KEY) || '{}');
    return all[docKey] && typeof all[docKey] === 'object' ? all[docKey] : {};
  } catch {
    return {};
  }
}

export function saveChecklistNote(
  docKey,
  itemIndex,
  noteText,
  storage = globalThis?.localStorage,
  now = new Date()
) {
  try {
    if (!storage || !docKey) return null;
    const all = JSON.parse(storage.getItem(CHECKLIST_NOTES_STORAGE_KEY) || '{}');
    const docNotes = all[docKey] && typeof all[docKey] === 'object' ? { ...all[docKey] } : {};
    const clean = String(noteText || '').trim();

    if (!clean) {
      delete docNotes[itemIndex];
    } else {
      docNotes[itemIndex] = {
        text: clean,
        savedAt: now.toLocaleString('tr-TR', {
          day: '2-digit',
          month: '2-digit',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        }),
      };
    }

    all[docKey] = docNotes;
    storage.setItem(CHECKLIST_NOTES_STORAGE_KEY, JSON.stringify(all));
    return docNotes;
  } catch {
    return null;
  }
}
