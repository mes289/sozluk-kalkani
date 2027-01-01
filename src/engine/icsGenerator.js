/**
 * SözlükKalkanı — İptal & Cayma Penceresi Hesaplayıcı ve .ics Takvim Üreticisi
 * - Metindeki başlangıç tarihi, süre (ay/yıl) ve ihbar süresinden (gün/saat)
 *   tahmini sözleşme bitiş ve son iptal/cayma tarihini hesaplar.
 * - RFC 5545 uyumlu tek tıkla indirilebilir .ics takvim hatırlatıcısı üretir.
 */

const TR_MONTHS = {
  ocak: 0,
  şubat: 1,
  mart: 2,
  nisan: 3,
  mayıs: 4,
  haziran: 5,
  temmuz: 6,
  ağustos: 7,
  eylül: 8,
  ekim: 9,
  kasım: 10,
  aralık: 11,
};

/**
 * Türkçe tarih metnini ("01.02.2026", "15/01/2026", "15 Ocak 2026") Date nesnesine çevirir.
 */
export function parseTurkishDate(raw) {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();

  const numeric = trimmed.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
  if (numeric) {
    const day = parseInt(numeric[1], 10);
    const month = parseInt(numeric[2], 10) - 1;
    const year = parseInt(numeric[3], 10);
    const d = new Date(Date.UTC(year, month, day));
    if (d.getUTCFullYear() === year && d.getUTCMonth() === month && d.getUTCDate() === day) {
      return d;
    }
  }

  const iso = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (iso) {
    const year = parseInt(iso[1], 10);
    const month = parseInt(iso[2], 10) - 1;
    const day = parseInt(iso[3], 10);
    return new Date(Date.UTC(year, month, day));
  }

  const named = trimmed.match(
    /^(\d{1,2})\s+(ocak|şubat|mart|nisan|mayıs|haziran|temmuz|ağustos|eylül|ekim|kasım|aralık)\s+(\d{4})$/i
  );
  if (named) {
    const day = parseInt(named[1], 10);
    const month = TR_MONTHS[named[2].toLocaleLowerCase('tr-TR')];
    const year = parseInt(named[3], 10);
    if (month !== undefined) {
      return new Date(Date.UTC(year, month, day));
    }
  }

  return null;
}

export function formatDateTR(date) {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return null;
  const dd = String(date.getUTCDate()).padStart(2, '0');
  const mm = String(date.getUTCMonth() + 1).padStart(2, '0');
  const yyyy = date.getUTCFullYear();
  return `${dd}.${mm}.${yyyy}`;
}

export function formatDateInputISO(date) {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return '';
  const dd = String(date.getUTCDate()).padStart(2, '0');
  const mm = String(date.getUTCMonth() + 1).padStart(2, '0');
  const yyyy = date.getUTCFullYear();
  return `${yyyy}-${mm}-${dd}`;
}

function addMonthsUTC(date, months) {
  const d = new Date(date.getTime());
  d.setUTCMonth(d.getUTCMonth() + months);
  return d;
}

function subtractDaysUTC(date, days) {
  const d = new Date(date.getTime());
  d.setUTCDate(d.getUTCDate() - days);
  return d;
}

/**
 * İptal & Cayma Penceresi Hesabı
 */
export function calculateCancellationWindow({
  startDateStr,
  commitmentMonths,
  noticeDays,
  noticeHours,
  contractTypeId,
  fallbackToday = new Date(),
}) {
  const parsedStart = parseTurkishDate(startDateStr);
  const startDate =
    parsedStart ||
    new Date(
      Date.UTC(
        fallbackToday.getFullYear(),
        fallbackToday.getMonth(),
        fallbackToday.getDate()
      )
    );
  const usedFallbackStart = !parsedStart;

  // Mesafeli satış / e-ticaret için 14 günlük yasal cayma penceresi desteği
  const effectiveMonths =
    commitmentMonths || (contractTypeId === 'ecommerce' ? 0 : 12);
  const isEcommerceWithdrawal = contractTypeId === 'ecommerce' && !commitmentMonths;

  let endDate;
  let lastCancelDate;
  let explanation;

  if (isEcommerceWithdrawal) {
    endDate = new Date(startDate.getTime());
    endDate.setUTCDate(endDate.getUTCDate() + 14);
    lastCancelDate = endDate;
    explanation = 'Teslim tarihinden itibaren 14 günlük yasal cayma penceresi baz alındı.';
  } else {
    endDate = addMonthsUTC(startDate, effectiveMonths);
    const effectiveNoticeDays =
      noticeDays || (noticeHours ? Math.max(1, Math.ceil(noticeHours / 24)) : 15);
    lastCancelDate = subtractDaysUTC(endDate, effectiveNoticeDays);
    explanation = `${effectiveMonths} ay süre sonundan ${
      noticeDays
        ? `${noticeDays} gün`
        : noticeHours
        ? `${noticeHours} saat`
        : '15 gün (güvenli tampon)'
    } öncesi son iptal bildirimi olarak hesaplandı.`;
  }

  const reminderDate = subtractDaysUTC(lastCancelDate, 3);

  return {
    startDate,
    startDateFormatted: formatDateTR(startDate),
    startDateISO: formatDateInputISO(startDate),
    usedFallbackStart,
    endDate,
    endDateFormatted: formatDateTR(endDate),
    lastCancelDate,
    lastCancelDateFormatted: formatDateTR(lastCancelDate),
    reminderDate,
    reminderDateFormatted: formatDateTR(reminderDate),
    effectiveMonths,
    effectiveNoticeDays: noticeDays || (noticeHours ? Math.ceil(noticeHours / 24) : 15),
    explanation,
  };
}

function escapeIcsText(str) {
  return String(str || '')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

function toIcsDate(date) {
  const yyyy = date.getUTCFullYear();
  const mm = String(date.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(date.getUTCDate()).padStart(2, '0');
  return `${yyyy}${mm}${dd}`;
}

/**
 * RFC 5545 uyumlu tek tıkla indirilebilir .ics takvim dosyası içeriği üretir.
 */
export function generateIcsContent({
  title = 'LexDetectors — Son İptal / Cayma Hatırlatıcısı',
  deadlineDate,
  description = '',
  uidPrefix = 'lexdetectors',
}) {
  const target = deadlineDate instanceof Date ? deadlineDate : parseTurkishDate(deadlineDate);
  if (!target || Number.isNaN(target.getTime())) {
    throw new Error('Geçerli bir son iptal tarihi gereklidir.');
  }

  const nextDay = new Date(target.getTime());
  nextDay.setUTCDate(nextDay.getUTCDate() + 1);

  const dtStart = toIcsDate(target);
  const dtEnd = toIcsDate(nextDay);
  const now = new Date();
  const dtStamp =
    `${now.getUTCFullYear()}` +
    `${String(now.getUTCMonth() + 1).padStart(2, '0')}` +
    `${String(now.getUTCDate()).padStart(2, '0')}T` +
    `${String(now.getUTCHours()).padStart(2, '0')}` +
    `${String(now.getUTCMinutes()).padStart(2, '0')}` +
    `${String(now.getUTCSeconds()).padStart(2, '0')}Z`;

  const uid = `${uidPrefix}-${dtStart}@lexdetectors.local`;
  const fullDesc = `${description}${
    description ? '\n\n' : ''
  }Not: Hukuki danışmanlık değildir; LexDetectors (SözlükKalkanı Kural Motoru) ön kontrol hatırlatıcısıdır.`;

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//LexDetectors//Iptal Hatirlatici//TR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${dtStamp}`,
    `DTSTART;VALUE=DATE:${dtStart}`,
    `DTEND;VALUE=DATE:${dtEnd}`,
    `SUMMARY:${escapeIcsText(title)}`,
    `DESCRIPTION:${escapeIcsText(fullDesc)}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    'TRIGGER:-P3D',
    `DESCRIPTION:${escapeIcsText(`3 gün kaldı: ${title}`)}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
}
