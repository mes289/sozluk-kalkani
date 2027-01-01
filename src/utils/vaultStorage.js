/**
 * SözlükKalkanı — Yerel Kasa, Yaklaşan Taahhüt Panosu, PIN Kilidi & Şifreli Yedek (AES-GCM)
 * - %100 sunucusuz, tarayıcı localStorage tabanlı
 * - Durum ayrımı: Aktif, İptal Penceresi Yakın, Arşiv
 * - Aylık toplam yük + bütçe çakışması uyarısı
 * - İsteğe bağlı PIN kilidi (Web Crypto SHA-256 + tuz)
 * - İsteğe bağlı Şifreli Yedek (Web Crypto PBKDF2 + AES-GCM 256-bit)
 */

export const VAULT_STORAGE_KEY = 'sozluk_kalkani_vault_v2';
export const LOCK_STORAGE_KEY = 'sozluk_kalkani_lock_v2';
export const VAULT_BUDGET_STORAGE_KEY = 'sozluk_kalkani_budget_limit_v1';

export const VAULT_TAGS = ['Ev', 'Abonelik', 'İş', 'Uygulama', 'Eğitim', 'Diğer'];

export const VAULT_STATUSES = [
  { id: 'active', label: 'Aktif' },
  { id: 'expiring', label: 'İptal Penceresi Yakın' },
  { id: 'archived', label: 'Arşiv' },
];

export function inferDefaultVaultTag(contractTypeId) {
  switch (contractTypeId) {
    case 'rent':
      return 'Ev';
    case 'subscription':
    case 'billing':
      return 'Abonelik';
    case 'work':
      return 'İş';
    case 'privacy':
      return 'Uygulama';
    case 'education':
      return 'Eğitim';
    default:
      return 'Diğer';
  }
}

export function loadMonthlyBudgetLimit(storage = globalThis?.localStorage) {
  try {
    if (!storage) return 25000;
    const raw = storage.getItem(VAULT_BUDGET_STORAGE_KEY);
    if (!raw) return 25000;
    const n = Number(raw);
    return Number.isFinite(n) && n > 0 ? n : 25000;
  } catch {
    return 25000;
  }
}

export function saveMonthlyBudgetLimit(limit, storage = globalThis?.localStorage) {
  try {
    const val = Math.max(0, Math.round(Number(limit) || 0));
    storage?.setItem(VAULT_BUDGET_STORAGE_KEY, String(val));
    return val;
  } catch {
    return 25000;
  }
}

export function loadVaultItems(storage = globalThis?.localStorage) {
  try {
    if (!storage) return [];
    const raw = storage.getItem(VAULT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((item) => ({
      ...item,
      status: item.status || 'active',
      monthlyAmount: Number(item.monthlyAmount) || 0,
    }));
  } catch {
    return [];
  }
}

export function saveVaultItems(items, storage = globalThis?.localStorage) {
  try {
    if (!storage) return false;
    storage.setItem(VAULT_STORAGE_KEY, JSON.stringify(items));
    return true;
  } catch {
    return false;
  }
}

export function createVaultEntry({ title, tag, text, result, status }) {
  const safeTag = VAULT_TAGS.includes(tag) ? tag : 'Diğer';
  const cleanTitle =
    (title || '').trim() ||
    `${result?.contractType?.label || 'Sözleşme'} (${new Date().toLocaleDateString('tr-TR')})`;

  const monthlyAmount =
    Number(result?.financialContext?.monthlyAmount) ||
    (result?.financialContext?.annualAmount
      ? Math.round(Number(result.financialContext.annualAmount) / 12)
      : 0);

  const lastCancelDate = result?.cancellationWindow?.lastCancelDate || null;
  const lastCancelDateISO =
    lastCancelDate instanceof Date && !Number.isNaN(lastCancelDate.getTime())
      ? lastCancelDate.toISOString()
      : null;

  let resolvedStatus = status || 'active';
  if (!status && lastCancelDateISO) {
    const daysLeft = Math.ceil((new Date(lastCancelDateISO).getTime() - Date.now()) / 86400000);
    if (daysLeft >= -7 && daysLeft <= 45) {
      resolvedStatus = 'expiring';
    }
  }

  return {
    id: `vault_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    title: cleanTitle,
    tag: safeTag,
    status: resolvedStatus,
    monthlyAmount,
    lastCancelDateISO,
    lastCancelDateFormatted: result?.cancellationWindow?.lastCancelDateFormatted || null,
    createdAt: new Date().toISOString(),
    trapScore: result?.trapScore?.score ?? 0,
    trapLabel: result?.trapScore?.label || 'Güvenli',
    redCount: result?.redCount ?? 0,
    yellowCount: result?.yellowCount ?? 0,
    contractTypeLabel: result?.contractType?.label || 'Genel Sözleşme',
    text: text || '',
  };
}

/**
 * Yaklaşan Taahhüt Panosu & Aylık Bütçe Çakışması Özeti
 */
export function summarizeVaultCommitments(items = [], monthlyBudgetLimit = 25000) {
  const activeItems = items.filter((i) => (i.status || 'active') === 'active');
  const expiringItems = items.filter((i) => i.status === 'expiring');
  const archivedItems = items.filter((i) => i.status === 'archived');

  const ongoingItems = [...activeItems, ...expiringItems];
  const totalMonthlyBurden = ongoingItems.reduce(
    (sum, item) => sum + Math.max(0, Number(item.monthlyAmount) || 0),
    0
  );

  const budgetLimit = Math.max(0, Number(monthlyBudgetLimit) || 0);
  const budgetExceeded = budgetLimit > 0 && totalMonthlyBurden > budgetLimit;
  const budgetUsagePercent =
    budgetLimit > 0 ? Math.min(200, Math.round((totalMonthlyBurden / budgetLimit) * 100)) : 0;

  // Aynı ay içinde son iptal tarihi çakışan taahhütler
  const cancelMonthGroups = new Map();
  ongoingItems.forEach((item) => {
    if (!item.lastCancelDateISO) return;
    const d = new Date(item.lastCancelDateISO);
    if (Number.isNaN(d.getTime())) return;
    const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const arr = cancelMonthGroups.get(ym) || [];
    arr.push(item.title);
    cancelMonthGroups.set(ym, arr);
  });

  const collidingMonths = [...cancelMonthGroups.entries()]
    .filter(([, titles]) => titles.length >= 2)
    .map(([month, titles]) => ({ month, titles }));

  return {
    activeCount: activeItems.length,
    expiringCount: expiringItems.length,
    archivedCount: archivedItems.length,
    totalMonthlyBurden,
    budgetLimit,
    budgetExceeded,
    budgetUsagePercent,
    collidingMonths,
  };
}

export function exportVaultToJson(items) {
  return JSON.stringify(
    {
      schema: 'sozluk-kalkani-vault/v2',
      exportedAt: new Date().toISOString(),
      count: items.length,
      items,
    },
    null,
    2
  );
}

export function exportVaultToMarkdown(items) {
  const lines = [
    '# LexDetectors — Yerel Kasa Özeti',
    '',
    `Toplam Kayıt: **${items.length}**`,
    '',
  ];

  items.forEach((item, idx) => {
    const statusLabel =
      VAULT_STATUSES.find((s) => s.id === (item.status || 'active'))?.label || 'Aktif';
    lines.push(`## ${idx + 1}. ${item.title} [${item.tag} · ${statusLabel}]`);
    lines.push(
      `- **Tarih:** ${new Date(item.createdAt).toLocaleString('tr-TR')} | **Skor:** ${
        item.trapScore
      }/100 (${item.trapLabel}) | **Aylık Yük:** ${
        item.monthlyAmount > 0 ? `${Math.round(item.monthlyAmount).toLocaleString('tr-TR')} TL` : '-'
      }`
    );
    lines.push('');
    lines.push('```text');
    lines.push(item.text.slice(0, 600) + (item.text.length > 600 ? '...' : ''));
    lines.push('```');
    lines.push('');
  });

  lines.push('---');
  lines.push('*Not: Hukuki danışmanlık değildir; yerel ön kontrol kayıtlarıdır.*');
  return lines.join('\n');
}

/**
 * ============================================================================
 * ŞİFRELİ YEDEK (PBKDF2 + AES-GCM 256-bit, %100 İstemci Taraflı)
 * ============================================================================
 */
function bytesToBase64(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64) {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function deriveAesKey(password, saltBytes) {
  const subtle = globalThis?.crypto?.subtle;
  if (!subtle) {
    throw new Error('Bu tarayıcı Web Crypto şifreleme desteğini sunmuyor.');
  }
  const keyMaterial = await subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    { name: 'PBKDF2' },
    false,
    ['deriveKey']
  );
  return subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: saltBytes,
      iterations: 100000,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function encryptVaultBackup(payloadObj, password) {
  const cleanPass = String(password || '').trim();
  if (cleanPass.length < 4) {
    return { ok: false, error: 'Yedek parolası en az 4 karakter olmalıdır.' };
  }
  try {
    const salt = new Uint8Array(16);
    const iv = new Uint8Array(12);
    globalThis.crypto.getRandomValues(salt);
    globalThis.crypto.getRandomValues(iv);

    const key = await deriveAesKey(cleanPass, salt);
    const plaintext = new TextEncoder().encode(JSON.stringify(payloadObj));
    const cipherBuf = await globalThis.crypto.subtle.encrypt(
      { name: 'AES-GCM', iv },
      key,
      plaintext
    );

    const envelope = {
      schema: 'sozluk-kalkani-encrypted-backup/v1',
      alg: 'AES-GCM-256',
      kdf: 'PBKDF2-SHA256-100k',
      createdAt: new Date().toISOString(),
      salt: bytesToBase64(salt),
      iv: bytesToBase64(iv),
      ciphertext: bytesToBase64(new Uint8Array(cipherBuf)),
    };

    return { ok: true, encryptedJson: JSON.stringify(envelope, null, 2) };
  } catch (err) {
    return { ok: false, error: err?.message || 'Şifreli yedek oluşturulamadı.' };
  }
}

export async function decryptVaultBackup(encryptedJsonStr, password) {
  const cleanPass = String(password || '').trim();
  if (cleanPass.length < 4) {
    return { ok: false, error: 'Parola en az 4 karakter olmalıdır.' };
  }
  try {
    const envelope = JSON.parse(encryptedJsonStr);
    if (
      (envelope?.schema !== 'sozluk-kalkani-encrypted-backup/v1' &&
        envelope?.schema !== 'lexdetectors-encrypted-backup/v1') ||
      !envelope.salt ||
      !envelope.iv ||
      !envelope.ciphertext
    ) {
      return { ok: false, error: 'Geçerli bir LexDetectors şifreli yedeği değil.' };
    }

    const salt = base64ToBytes(envelope.salt);
    const iv = base64ToBytes(envelope.iv);
    const ciphertext = base64ToBytes(envelope.ciphertext);
    const key = await deriveAesKey(cleanPass, salt);

    const plainBuf = await globalThis.crypto.subtle.decrypt(
      { name: 'AES-GCM', iv },
      key,
      ciphertext
    );
    const payload = JSON.parse(new TextDecoder().decode(plainBuf));
    return { ok: true, payload };
  } catch {
    return { ok: false, error: 'Parola hatalı veya yedek dosyası bozulmuş.' };
  }
}

/**
 * Web Crypto SHA-256 tabanlı yerel PIN kilidi (sunucusuz, düz metin saklamaz)
 */
async function sha256Hex(input) {
  if (globalThis?.crypto?.subtle) {
    const encoded = new TextEncoder().encode(input);
    const buf = await globalThis.crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

export function getLockConfig(storage = globalThis?.localStorage) {
  try {
    if (!storage) return { enabled: false };
    const raw = storage.getItem(LOCK_STORAGE_KEY);
    if (!raw) return { enabled: false };
    const parsed = JSON.parse(raw);
    return {
      enabled: Boolean(parsed?.enabled && parsed?.hash && parsed?.salt),
      hash: parsed?.hash || null,
      salt: parsed?.salt || null,
    };
  } catch {
    return { enabled: false };
  }
}

export async function enablePinLock(pin, storage = globalThis?.localStorage) {
  const cleanPin = String(pin || '').trim();
  if (cleanPin.length < 4) {
    return { ok: false, error: 'PIN en az 4 karakter olmalıdır.' };
  }
  const salt = `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  const hash = await sha256Hex(`${salt}:${cleanPin}`);
  try {
    storage?.setItem(LOCK_STORAGE_KEY, JSON.stringify({ enabled: true, salt, hash }));
    return { ok: true };
  } catch {
    return { ok: false, error: 'Yerel depolamaya yazılamadı.' };
  }
}

export async function verifyPinLock(pin, storage = globalThis?.localStorage) {
  const cfg = getLockConfig(storage);
  if (!cfg.enabled) return true;
  const candidate = await sha256Hex(`${cfg.salt}:${String(pin || '').trim()}`);
  return candidate === cfg.hash;
}

export function disablePinLock(storage = globalThis?.localStorage) {
  try {
    storage?.removeItem(LOCK_STORAGE_KEY);
  } catch {
    // Sessiz geç
  }
  return { ok: true };
}
