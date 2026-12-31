/**
 * SözlükKalkanı — %100 İstemci Taraflı Deterministik Analiz Motoru (v4)
 *
 * Yenilikler:
 * - Düz paragraflarda ".", ";", "ancak", "fakat", "buna karşılık", "aksi takdirde", "hariç"
 *   sınırlarından akıllı ve offset korumalı cümle/yan-hüküm bölme
 * - "şifreli saklanır", "sonlandırabilir", "iade edilir" vb. koruyucu ifadeler için güçlü Negation Guard
 * - "kalan ayların yarısı kadar cayma bedeli", "cayma bedeli yansıtılır", "iptal talebi iletmezseniz ... uzar",
 *   "erken kapama masrafı", "gecikme faizi", "açılmış kutu", "tek taraflı sipariş iptali" kalıplarının tespiti
 * - Sözleşme Türü Algılama & 3 Maddelik Kontrol Listesi
 * - "Metinde Ne Eksik?" (Muallak Madde Dedektörü)
 * - "Eski / Yeni Karşılaştır" (Diff Modu)
 * - E-posta ve WhatsApp / Kısa Mesaj formatlı İtiraz / Revize taslağı
 */

export const RISK_CATEGORIES = {
  unilateral: { id: 'unilateral', label: 'Tek Taraflı Yetki' },
  penalty: { id: 'penalty', label: 'Cezai Şart / Cayma' },
  renewal: { id: 'renewal', label: 'Otomatik Yenileme' },
  privacy: { id: 'privacy', label: 'Veri Paylaşımı' },
  protective: { id: 'protective', label: 'Koruyucu Madde' },
};

function formatTRY(amount) {
  if (!Number.isFinite(amount) || amount <= 0) return null;
  return `${Math.round(amount).toLocaleString('tr-TR')} TL`;
}

function parseTurkishNumber(raw) {
  if (!raw) return null;
  const cleaned = raw.replace(/\./g, '').replace(',', '.').replace(/[^\d.]/g, '');
  const val = parseFloat(cleaned);
  return Number.isFinite(val) ? val : null;
}

function isStandaloneHeading(text) {
  const trimmed = text.trim();
  if (trimmed.length < 16) return true;
  if (trimmed === trimmed.toLocaleUpperCase('tr-TR') && !/[.!?]$/.test(trimmed)) {
    return true;
  }
  if (/^Madde\s+\d+\s*[-–:.]\s*[^.:!?]+$/i.test(trimmed) && trimmed.length < 95) {
    return true;
  }
  return false;
}

function stripLeadingClauseHeader(sentenceObj) {
  const { text, start, end } = sentenceObj;
  const headerWithColon = text.match(/^(?:Madde\s+\d+\s*[-–:.]\s*[^:\n]{2,80}:\s*)/i);
  if (headerWithColon) {
    const prefixLen = headerWithColon[0].length;
    const body = text.slice(prefixLen).trim();
    if (body.length > 0) {
      const lead = text.slice(prefixLen).indexOf(body);
      return { text: body, start: start + prefixLen + lead, end };
    }
  }

  const bareMaddePrefix = text.match(/^(?:Madde\s+\d+\s*[-–:.]\s+)/i);
  if (bareMaddePrefix) {
    const prefixLen = bareMaddePrefix[0].length;
    const body = text.slice(prefixLen).trim();
    if (body.length > 0) {
      const lead = text.slice(prefixLen).indexOf(body);
      return { text: body, start: start + prefixLen + lead, end };
    }
  }

  return sentenceObj;
}

/**
 * Düz paragraflar dahil metni ".", "!", "?", ";" sınırlarından offset koruyarak böler.
 */
export function splitIntoSentences(text) {
  const sentences = [];
  if (!text || !text.trim()) return sentences;

  const lineRegex = /[^\n]+/g;
  let lineMatch;

  while ((lineMatch = lineRegex.exec(text)) !== null) {
    const lineText = lineMatch[0];
    const lineStart = lineMatch.index;

    let cursor = 0;
    for (let i = 0; i < lineText.length; i++) {
      const ch = lineText[i];
      const isEndPunct = ch === '.' || ch === '!' || ch === '?' || ch === ';';
      if (!isEndPunct) continue;

      const prevChar = i > 0 ? lineText[i - 1] : '';
      const nextChar = i + 1 < lineText.length ? lineText[i + 1] : '';

      // Sayı içindeki nokta: 15.000 veya 01.02.2026
      if (ch === '.' && /\d/.test(prevChar) && /\d/.test(nextChar)) {
        continue;
      }

      // Sıra sayısı: "5. günü", "1. madde"
      if (ch === '.' && /\d/.test(prevChar) && nextChar === ' ') {
        const afterSpace = lineText.slice(i + 2);
        if (/^[a-zçğıöşü]/.test(afterSpace)) {
          continue;
        }
      }

      if (i === lineText.length - 1 || nextChar === ' ') {
        const slice = lineText.slice(cursor, i + 1);
        const trimmed = slice.trim().replace(/;$/, '').trim();
        if (trimmed.length > 0) {
          const leadSpaces = slice.indexOf(trimmed);
          sentences.push({
            text: trimmed,
            start: lineStart + cursor + leadSpaces,
            end: lineStart + cursor + leadSpaces + trimmed.length,
          });
        }
        cursor = i + 1;
      }
    }

    if (cursor < lineText.length) {
      const slice = lineText.slice(cursor);
      const trimmed = slice.trim();
      if (trimmed.length > 0) {
        const leadSpaces = slice.indexOf(trimmed);
        sentences.push({
          text: trimmed,
          start: lineStart + cursor + leadSpaces,
          end: lineStart + cursor + leadSpaces + trimmed.length,
        });
      }
    }
  }

  return sentences;
}

/**
 * Çelişki / İstisna ve Kritik Bağlaç Bölücü:
 * "ancak", "fakat", "lakin", "buna karşılık", "aksi takdirde", "aksi halde",
 * "bununla birlikte", "şu kadar ki", "istisna olarak", "hariç"
 */
export function splitClauseByExceptions(sentenceObj) {
  const { text, start } = sentenceObj;
  const exceptionRegex =
    /(?:[;,]\s*|\s+)(?=(?:ancak|fakat|lakin|buna\s+karşılık|aksi\s+takdirde|aksi\s+halde|bununla\s+birlikte|şu\s+kadar\s+ki|istisna\s+olarak)\b)/gi;

  const splitIndices = [];
  let match;
  while ((match = exceptionRegex.exec(text)) !== null) {
    const clauseStart = match.index + match[0].length;
    if (clauseStart > 0 && clauseStart < text.length) {
      splitIndices.push({ rawBreak: match.index, nextStart: clauseStart });
    }
  }

  if (splitIndices.length === 0) {
    return [sentenceObj];
  }

  const parts = [];
  let currentStart = 0;

  for (const brk of splitIndices) {
    const leftRaw = text.slice(currentStart, brk.rawBreak);
    const leftTrimmed = leftRaw.trim();
    if (leftTrimmed.length > 0) {
      const lead = leftRaw.indexOf(leftTrimmed);
      parts.push({
        text: leftTrimmed,
        start: start + currentStart + lead,
        end: start + currentStart + lead + leftTrimmed.length,
      });
    }
    currentStart = brk.nextStart;
  }

  const tailRaw = text.slice(currentStart);
  const tailTrimmed = tailRaw.trim();
  if (tailTrimmed.length > 0) {
    const lead = tailRaw.indexOf(tailTrimmed);
    parts.push({
      text: tailTrimmed,
      start: start + currentStart + lead,
      end: start + currentStart + lead + tailTrimmed.length,
    });
  }

  return parts.length > 0 ? parts : [sentenceObj];
}

/**
 * ============================================================================
 * A) KORUYUCU / OLUMSUZLUK KORUMASI (NEGATION & POLARITY GUARD)
 * ============================================================================
 */

export const NEGATION_VERB_REGEX =
  /\b(uygulanmaz|alınmaz|tahsil\s+edilmez|istenmez|ödenmez|paylaşılmaz|satılmaz|devredilmez|aktarılmaz|uzamaz|yenilenmez|değiştirilemez|güncellenemez|artırılamaz|yapılmaz|yoktur|bulunmamaktadır|kesilmez|kullanılmaz|saklanmaz|toplanmaz|talep\s+edilmez|yansıtılmaz)\b/i;

export const PROTECTIVE_RIGHT_REGEX =
  /(açıkça\s+onay\s+vermezse|açık\s+onayı\s+olmadan\s+(?:değiştirilemez|uzamaz|yenilenmez|paylaşılmaz)|hiçbir\s+gerekçe\s+göstermeden|dilediği\s+zaman\s+(?:sonlandırabilir|iptal\s+edebilir)|kullanılmayan\s+(?:günlerin|dönem)[^.;\n]*(?:iade\s+edilir|geri\s+ödenir)|(?:ücreti|bedeli|depozito)\s+(?:iade\s+edilir|geri\s+ödenir)|ücretsiz\s+iptal|sabit\s+fiyat|tüketici\s+hakem\s+heyeti|kayıt\s+ücreti\s+alınmaz|ceza\s+ödemeden|ek\s+(?:bir\s+)?ücret\s+(?:alınmaz|ödenmez|talep\s+edilmez)|şifreli(?:\s+olarak)?\s+saklanır|şifrelenerek\s+saklanır|şifrelenir)/i;

const HARMFUL_NEGATION_REGEX =
  /(?:depozito|bedel|ücret|tutar|peşinat|kayıt\s+ücreti)[^.;\n]*\biade\s+edilmez\b|\biade\s+yapılmaz\b|\bgeri\s+ödenmez\b|\bpeşinat\s+yanar\b|\bcayma\s+hakkı\s+kabul\s+edilmez\b/i;

function extractMatchedKeywords(text, keywordRegex) {
  const globalRe = new RegExp(keywordRegex.source, 'gi');
  const seen = new Set();
  const matches = [];
  let m;
  while ((m = globalRe.exec(text)) !== null) {
    const clean = m[0].trim();
    const key = clean.toLocaleLowerCase('tr-TR');
    if (clean && !seen.has(key)) {
      seen.add(key);
      matches.push(clean);
    }
    if (matches.length >= 4) break;
  }
  return matches;
}

export function isNegatedForCategory(clauseText, category) {
  const s = clauseText.toLocaleLowerCase('tr-TR');

  switch (category) {
    case 'penalty': {
      if (
        HARMFUL_NEGATION_REGEX.test(s) ||
        /kalan\s+ayların\s+(?:tamamı|toplam|yarısı)|cayma\s+bedeli\s+yansıtılır|erken\s+kapama\s+masrafı|gecikme\s+faizi/i.test(
          s
        )
      ) {
        return false;
      }
      return (
        /(?:cezai\s+şart|cayma\s+bedeli|erken\s+fesih|erken\s+iptal|erken\s+çıkış|tazminat|ceza|ek\s+ücret|kayıt\s+ücreti)[^.;\n]*\b(?:uygulanmaz|alınmaz|tahsil\s+edilmez|istenmez|ödenmez|kesilmez|yoktur|bulunmamaktadır|talep\s+edilmez|yansıtılmaz)\b/i.test(
          s
        ) ||
        /\b(?:uygulanmaz|alınmaz|tahsil\s+edilmez|istenmez|ödenmez|kesilmez|yoktur|bulunmamaktadır|yansıtılmaz)\b/.test(
          s
        ) ||
        /(?:ücretsiz\s+iptal|ceza\s+ödemeden|iade\s+edilir|geri\s+ödenir|hiçbir\s+gerekçe\s+göstermeden|dilediği\s+zaman\s+(?:sonlandırabilir|iptal\s+edebilir))/i.test(
          s
        )
      );
    }

    case 'unilateral': {
      return (
        /(?:değiştirilemez|güncellenemez|artırılamaz|zam\s+yapılmaz|yapılmaz|edilemez)\b/i.test(s) ||
        /(?:sabit\s+fiyat|açıkça\s+onay\s+vermezse|karşılıklı\s+onay\s+olmadan)/i.test(s)
      );
    }

    case 'renewal': {
      if (
        /(?:kendiliğinden[^.;\n]*uzar|otomatik(?:\s+olarak)?\s+yenilenir|\d+\s*yıl\s*daha\s*uzar)/i.test(
          s
        ) &&
        !/(?:uzamaz|yenilenmez)/i.test(s)
      ) {
        return false;
      }
      return (
        /\b(?:uzamaz|yenilenmez|otomatik\s+olarak\s+yenilenmez|kendiliğinden\s+uzamaz)\b/i.test(s) ||
        /açıkça\s+onay\s+vermezse[^.;\n]*(?:uzamaz|yenilenmez|sona\s+erer)/i.test(s)
      );
    }

    case 'privacy': {
      return (
        /\b(?:paylaşılmaz|satılmaz|devredilmez|aktarılmaz|kullanılmaz|toplanmaz|saklanmaz|işlenmez)\b/i.test(
          s
        ) || /şifreli(?:\s+olarak)?\s+saklanır|şifrelenerek\s+saklanır/i.test(s)
      );
    }

    default:
      return false;
  }
}

export function evaluateClausePolarity(clauseText) {
  const s = clauseText.toLocaleLowerCase('tr-TR');

  let protectiveScore = 0;
  let riskScore = 0;

  if (PROTECTIVE_RIGHT_REGEX.test(s)) protectiveScore += 2;
  if (NEGATION_VERB_REGEX.test(s) && !HARMFUL_NEGATION_REGEX.test(s)) protectiveScore += 2;

  for (const rule of RISK_RULES) {
    if (rule.pattern.test(s) && !isNegatedForCategory(s, rule.category)) {
      riskScore += 3;
    }
  }

  if (riskScore > 0) return { polarity: 'risky', protectiveScore, riskScore };
  if (protectiveScore > 0) return { polarity: 'protective', protectiveScore, riskScore };
  return { polarity: 'neutral', protectiveScore, riskScore };
}

/**
 * ============================================================================
 * B) GERÇEK RİSK SİNYALLERİ VE DİNAMİK AÇIKLAMA ÜRETİMİ
 * ============================================================================
 */

function extractLocalMetrics(sentence) {
  const moneyMatch = sentence.match(/(\d{1,3}(?:\.\d{3})*(?:,\d+)?|\d+(?:,\d+)?)\s*(?:tl|₺)/i);
  const localAmount = moneyMatch ? parseTurkishNumber(moneyMatch[1]) : null;

  const isAnnualLocal = /yıllık|\/\s*yıl|1\s*yıl(?:lık)?/i.test(sentence);
  const isMonthlyLocal = /aylık|\/\s*ay/i.test(sentence);

  const percentMatch = sentence.match(/%\s*(\d+(?:[.,]\d+)?)/);
  const localPercent = percentMatch ? percentMatch[1] : null;

  const hoursMatch = sentence.match(/(\d+)\s*saat/i);
  const localHours = hoursMatch ? parseInt(hoursMatch[1], 10) : null;

  const daysMatch = sentence.match(/(\d+)\s*gün/i);
  const localDays = daysMatch ? parseInt(daysMatch[1], 10) : null;

  const monthsMatch = sentence.match(/(\d+)\s*ay(?:lık)?/i);
  const localMonths = monthsMatch ? parseInt(monthsMatch[1], 10) : null;

  const yearsMatch = sentence.match(/(\d+)\s*yıl/i);
  const localYears = yearsMatch ? parseInt(yearsMatch[1], 10) : null;

  return {
    localAmount,
    isAnnualLocal,
    isMonthlyLocal,
    localPercent,
    localHours,
    localDays,
    localMonths,
    localYears,
  };
}

const RISK_RULES = [
  // 1. CEZAİ ŞART / CAYMA (Kırmızı)
  {
    id: 'penalty_clause',
    category: 'penalty',
    ruleLabel: 'Cezai Şart & Cayma Kuralı',
    keywordExtractor:
      /(cezai\s+şart|cayma\s+bedeli(?:\s+yansıtılır)?|kalan\s+ayların\s+(?:yarısı|tamamı|toplam)|kalan\s+taksitlerin\s+tamamı|erken\s+(?:fesih|çıkış|iptal|bırakma|kapama\s+masrafı)|gecikme\s+faizi|açılmış\s+kutu|cayma\s+hakkı\s+kabul\s+edilmez|depozito[^.;\n]*iade\s+edilmez|iade\s+edilmez|peşinat\s+yanar|tazminat)/i,
    pattern:
      /(cezai\s+şart\s*(?:uygulanır|ödemesi|ödenir|tahsil)|cayma\s+bedeli\s*(?:tahsil|ödenir|alınır|uygulanır|olarak|yansıtılır)|kalan\s+ayların\s+(?:yarısı|tamamı|toplam)|kalan\s+taksitlerin\s+tamamı|erken\s+fesih\s+bedeli|erken\s+kapama\s+masrafı|gecikme\s+faizi|açılmış\s+kutu[^.;\n]*(?:kabul\s+edilmez|iade\s+edilmez)|cayma\s+hakkı\s+kabul\s+edilmez|erken\s+(?:çıkış|iptal|fesih|bırakma)[^.;\n]*(?:ceza|bedel|tazminat|ödemesi|tahsil|yanar|iade\s+edilmez)|(?:depozito|ücretleri|bedeli|kayıt\s+ücreti)[^.;\n]*iade\s+edilmez|peşinat\s+yanar|tazminat\s+(?:ödemesi|ödenir|tahsil))/i,
    evaluate(sentence, ctx) {
      const s = sentence.toLocaleLowerCase('tr-TR');
      const local = extractLocalMetrics(sentence);

      const hasHalfRemaining = /kalan\s+ayların\s+yarısı/.test(s);
      const hasRemaining = /kalan\s+(?:ayların|taksitlerin)/.test(s);
      const hasNoRefund = /iade\s+edilmez|peşinat\s+yanar|iade\s+yapılmaz/.test(s);
      const hasDeposit = /depozito/.test(s);
      const hasEarlyCloseFee = /erken\s+kapama\s+masrafı/.test(s);
      const hasLateInterest = /gecikme\s+faizi/.test(s);
      const hasOpenedBox = /açılmış\s+kutu|cayma\s+hakkı\s+kabul\s+edilmez/.test(s);
      const penaltyMultMatch = sentence.match(
        /(\d+)\s*aylık\s*(?:kira|üyelik|abonelik|ücret)\s*(?:bedeli|tutarı)?/i
      );
      const penaltyMult = penaltyMultMatch ? parseInt(penaltyMultMatch[1], 10) : null;

      const parts = [];
      if (hasHalfRemaining) {
        parts.push(
          'Taahhüt bitmeden iptal ederseniz kullanmayacağınız kalan ayların yarısı kadar cayma bedeli yansıtılır'
        );
      } else if (penaltyMult) {
        parts.push(
          `Süre dolmadan ayrılırsanız ${penaltyMult} aylık bedel tutarında cezai şart ödemeniz gerekir`
        );
      } else if (hasRemaining) {
        parts.push(
          'Süre bitmeden bıraksanız bile kullanmayacağınız kalan ayların/taksitlerin tamamı sizden tahsil edilir'
        );
      } else if (hasEarlyCloseFee || hasLateInterest) {
        parts.push(
          `Borcu erken kapatsanız dahi ek masraf${
            hasLateInterest ? ' ve gecikmede yüksek faiz yükü' : ''
          } uygulanır`
        );
      } else if (hasOpenedBox) {
        parts.push(
          'Ürünün ambalajı açıldığı gerekçesiyle yasal iade/cayma hakkınız reddedilip ücretiniz geri ödenmez'
        );
      } else if (local.localAmount) {
        parts.push(
          `Erken fesih durumunda ${formatTRY(local.localAmount)} tutarında cayma/ceza bedeli talep edilir`
        );
      } else if (hasDeposit && hasNoRefund) {
        parts.push('Sözleşmeden erken çıkarsanız peşin ödediğiniz depozito geri verilmez');
      } else if (hasNoRefund) {
        parts.push('İptal veya vazgeçme halinde önceden ödediğiniz ücretler iade edilmez');
      } else {
        parts.push('Sözleşmeden vaktinden önce çıkmanız halinde cayma bedeli veya mali ceza uygulanır');
      }

      if (hasDeposit && hasNoRefund && penaltyMult) {
        parts.push('ayrıca depozitonuz iade edilmez');
      } else if (hasNoRefund && hasRemaining && !hasHalfRemaining) {
        parts.push('ve ödenen ücretler geri verilmez');
      }

      const plainTurkish = `${parts.join('; ')}.`;

      let consequence;
      if (hasHalfRemaining && ctx.monthlyAmount && (local.localMonths || ctx.commitmentMonths)) {
        const totalM = local.localMonths || ctx.commitmentMonths;
        const sampleUsed = Math.max(1, Math.floor(totalM / 3));
        const rem = totalM - sampleUsed;
        const halfCost = formatTRY((rem * ctx.monthlyAmount) / 2);
        consequence = `Örneğin ${sampleUsed}. ayda ayrılırsanız, kullanmayacağınız kalan ${rem} ayın yarısı olarak yaklaşık ${halfCost} cayma bedeli ödersiniz.`;
      } else if (hasHalfRemaining) {
        consequence =
          'Erken iptalde kullanmayacağınız kalan ayların yarısı kadar ek cayma bedeli faturanıza yansıtılır.';
      } else if (penaltyMult && ctx.monthlyAmount) {
        const total = formatTRY(penaltyMult * ctx.monthlyAmount);
        consequence = `Süre dolmadan ayrılırsanız, kullanmadığınız dönem için fazladan ${total} (${penaltyMult} × ${formatTRY(
          ctx.monthlyAmount
        )}) ceza ödemeniz gerekir${hasDeposit && hasNoRefund ? ' ve depozitonuzu kaybedersiniz' : ''}.`;
      } else if (hasRemaining && ctx.monthlyAmount && (local.localMonths || ctx.commitmentMonths)) {
        const totalM = local.localMonths || ctx.commitmentMonths;
        const sampleUsed = Math.max(1, Math.floor(totalM / 3));
        const rem = totalM - sampleUsed;
        consequence = `Örneğin ${sampleUsed}. ayda çıkarsanız, yararlanmayacağınız kalan ${rem} ay için tek seferde ${formatTRY(
          rem * ctx.monthlyAmount
        )} ödemek zorunda kalırsınız.`;
      } else if (hasEarlyCloseFee && local.localPercent) {
        consequence = `Borcunuzu erkenden kapatmak isteseniz bile %${local.localPercent} erken kapama masrafı ödersiniz; gecikmede ek faiz işler.`;
      } else if (hasOpenedBox) {
        consequence =
          'Ürünü kontrol etmek için kutusunu açtığınızda memnun kalmasanız bile iade edememe ve ödediğiniz tutarı kaybetme riski doğar.';
      } else if (local.localAmount) {
        consequence = `Vaktinden önce ayrılmanız durumunda doğrudan ${formatTRY(
          local.localAmount
        )} ek ödeme yükümlülüğü doğar.`;
      } else {
        consequence =
          'Sözleşmede üst sınır belirtilmediği için erken çıkışta öngörülemeyen ek maliyet riski doğurur.';
      }

      let counterProposal;
      if (hasOpenedBox) {
        counterProposal =
          '6502 sayılı Kanun kapsamında 14 günlük cayma hakkı saklıdır; ürünün olağan kontrol amacıyla açılması iade hakkını ortadan kaldırmaz ve bedel 14 gün içinde iade edilir.';
      } else if (hasEarlyCloseFee || hasLateInterest) {
        counterProposal =
          'Tüketici borcu vadesinden önce kapatırsa yasal erken ödeme indirimi uygulanır; ek kapama masrafı alınmaz ve gecikme faizi yasal üst sınırı aşamaz.';
      } else if (hasDeposit || penaltyMult) {
        counterProposal =
          'Kiracı en az 30 gün önceden yazılı bildirimle sözleşmeyi cezasız sonlandırabilir; taşınmazda hasar yoksa depozito eksiksiz iade edilir.';
      } else {
        counterProposal =
          'Erken iptal halinde yalnızca o güne kadar fiilen sağlanan indirim tutarı talep edilir; kalan aylar için ek cezai şart uygulanmaz ve kullanılmayan dönem bedeli iade edilir.';
      }

      return { severity: 'high', plainTurkish, consequence, counterProposal };
    },
  },

  // 2. TEK TARAFLI YETKİ (Kırmızı / Sarı)
  {
    id: 'unilateral_power',
    category: 'unilateral',
    ruleLabel: 'Tek Taraflı Yetki Kuralı',
    keywordExtractor:
      /(tek\s+taraflı(?:\s+iptal)?|haber\s+vermeden|bildirimde\s+bulunmaksızın|önceden\s+bildir(?:ilmeden|meksizin)|dilediği\s+zaman|onay\s+gerekmeden|ücret\s+güncelleme|fiyat\s+güncelleme|değiştirme\s+hakkı|saklı\s+tutar)/i,
    pattern:
      /(tek\s+taraflı\s+(?:olarak\s+)?(?:belirle|değiştir|güncelle|artır|zam|iptal)|haber\s+vermeden[^.;\n]*(?:güncelle|değiştir|artır|zam|iptal)|bildirimde\s+bulunmaksızın[^.;\n]*(?:değiştir|güncelle|artır|zam|iptal)|önceden\s+bildir(?:ilmeden|meksizin)[^.;\n]*(?:değiştir|güncelle|artır|zam|iptal)|dilediği\s+zaman\s+(?:tek\s+taraflı\s+)?(?:değiştir|güncelle|artır|zam\s+yap|iptal)|onay\s+gerekmeden\s+değiştir|(?:ücret|fiyat|tarife|kira|şartları|müfredat|komisyon)[^.;\n]*(?:güncelleme|değiştirme)\s+hakkı(?:nı)?\s+saklı\s+tutar)/i,
    evaluate(sentence, ctx) {
      const s = sentence.toLocaleLowerCase('tr-TR');
      const local = extractLocalMetrics(sentence);

      // Sıkı bağlam doğrulaması: "zaman" ve "saklı tutar" gibi sözcüklerle çakışmadan yalnızca gerçek fiyat/ücret terimlerini yakala
      const explicitPriceMention =
        /(?:^|[^\p{L}])(ücret\p{L}*|fiyat\p{L}*|tarife\p{L}*|kira\p{L}*|bedel\p{L}*|komisyon\p{L}*|zam(?:m\p{L}*|lar\p{L}*)?)(?=$|[^\p{L}])/iu.test(
          s
        ) || /(?:\d+\s*(?:tl|₺)|%\s*\d+)/i.test(s);
      const isPolicyOrTermsOnly =
        /(gizlilik\s+politikası|kullanım\s+şartları|kullanım\s+koşulları|izinleri|politikası)/.test(
          s
        ) && !explicitPriceMention;

      const involvesPrice = explicitPriceMention && !isPolicyOrTermsOnly;
      const involvesOrderCancel = /siparişi\s+tek\s+taraflı\s+iptal/.test(s);
      const involvesCurriculum = /müfredat|ders\s+saatleri|eğitmen/.test(s);
      const noNotice =
        /(haber\s+vermeden|bildirimde\s+bulunmaksızın|önceden\s+bildir(?:ilmeden|meksizin)|dilediği\s+zaman)/.test(
          s
        );

      const severity = involvesPrice || noNotice || involvesOrderCancel ? 'high' : 'medium';

      let plainTurkish;
      if (involvesOrderCancel) {
        plainTurkish =
          'Satıcı size haber vermeden onaylanmış siparişinizi tek taraflı iptal edebilir.';
      } else if (involvesCurriculum) {
        plainTurkish =
          'Kurum size önceden haber vermeden ders saatlerini, eğitmeni veya müfredatı tek taraflı değiştirebilir.';
      } else if (involvesPrice && noNotice) {
        plainTurkish =
          'Karşı taraf size önceden haber vermeden ve onayınızı almadan ücreti tek taraflı artırabilir.';
      } else if (involvesPrice) {
        plainTurkish = local.localPercent
          ? `Karşı taraf ücreti sizin onayınız olmadan %${local.localPercent} oranına kadar tek başına güncelleyebilir.`
          : 'Karşı taraf herhangi bir üst sınır koymadan yeni dönem ücretini tek başına belirleyebilir.';
      } else if (isPolicyOrTermsOnly || noNotice) {
        plainTurkish =
          'Gizlilik politikası, izinler ve kullanım koşulları size önceden bildirilmeden karşı tarafça tek taraflı değiştirilebilir.';
      } else {
        plainTurkish =
          'Karşı taraf sözleşme koşullarını sizin açık onayınız olmadan değiştirme yetkisine sahiptir.';
      }

      let consequence;
      const baseAmount = local.localAmount || ctx.monthlyAmount || ctx.annualAmount;
      if (involvesOrderCancel) {
        consequence =
          'Ödemesini yaptığınız ürün satıcı tarafından tek taraflı iptal edilip teslim edilmeyebilir.';
      } else if (involvesCurriculum) {
        consequence =
          'Kayıt olurken anlaştığınız ders programı veya eğitmen kadrosu sonradan değiştirilse bile itiraz hakkınız zayıflar.';
      } else if (involvesPrice && local.localPercent && baseAmount) {
        const pct = parseFloat(local.localPercent.replace(',', '.'));
        const newAmt = formatTRY(baseAmount * (1 + pct / 100));
        consequence = `Mevcut ${formatTRY(
          baseAmount
        )} tutarındaki ödemeniz tek taraflı kararla %${local.localPercent} artarak ${newAmt} seviyesine çıkabilir.`;
      } else if (involvesPrice && baseAmount) {
        consequence = `Sözleşmede artış tavanı belirtilmediği için ${formatTRY(
          baseAmount
        )} olan tutar onayınız olmadan çok daha yüksek bir seviyeye çıkarılarak ek maliyet riski doğurur.`;
      } else if (involvesPrice) {
        consequence =
          'Sözleşmede üst sınır belirtilmediği için karşı tarafın kararıyla öngörülemeyen ek maliyet riski doğurur.';
      } else {
        consequence =
          'Onay verdiğiniz gün geçerli olan gizlilik sınırları, izinler ve kullanım koşulları size haber verilmeden aleyhinize daraltılabilir.';
      }

      let counterProposal;
      if (involvesPrice) {
        counterProposal =
          'Ücret veya tarife değişiklikleri en az 30 gün önceden yazılı olarak bildirilir, resmi TÜFE üst sınırını aşamaz ve kullanıcı değişiklik öncesinde cezasız iptal hakkına sahiptir.';
      } else if (involvesOrderCancel) {
        counterProposal =
          'Onaylanan siparişler mücbir sebep dışında tek taraflı iptal edilemez; zorunlu iptal halinde ödenen tutar derhal iade edilir.';
      } else {
        counterProposal =
          'Gizlilik politikası ve kullanım koşullarındaki esaslı değişiklikler en az 30 gün önceden bildirilir; kullanıcı yeni şartları kabul etmezse cezasız cayma ve hesabını kapatma hakkına sahiptir.';
      }

      return { severity, plainTurkish, consequence, counterProposal };
    },
  },

  // 3. OTOMATİK YENİLEME (Sarı / Kırmızı)
  {
    id: 'auto_renewal',
    category: 'renewal',
    ruleLabel: 'Otomatik Yenileme & İhbar Kuralı',
    keywordExtractor:
      /(kendiliğinden[^.;\n]*uzar|otomatik(?:\s+olarak)?\s+(?:yenilenir|devam\s+eder)|iptal\s+(?:talebi\s+iletmezseniz|edilmediği\s+takdirde)|yazılı\s+(?:bildirim|ihbar)|\d+\s*yıl\s*daha\s*uzar|\d+\s*(?:gün|saat)\s*önce)/i,
    pattern:
      /(kendiliğinden[^.;\n]*uzar|otomatik(?:\s+olarak)?\s+(?:yenilenir|devam\s+eder)|iptal\s+(?:talebi\s+iletmezseniz|edilmediği\s+takdirde)[^.;\n]*(?:uzar|yenilenir)|(?:yazılı\s+)?(?:bildirim|ihbar)[^.;\n]*(?:bulunmadığı\s+takdirde|yapılmazsa)[^.;\n]*(?:uzar|yenilenir)|\d+\s*yıl\s*daha\s*(?:kendiliğinden\s+)?uzar)/i,
    evaluate(sentence, ctx) {
      const s = sentence.toLocaleLowerCase('tr-TR');
      const local = extractLocalMetrics(sentence);

      const hours = local.localHours;
      const days = local.localDays;
      const renewDuration = local.localYears
        ? `${local.localYears} yıl`
        : local.localMonths
        ? `${local.localMonths} ay`
        : local.isAnnualLocal
        ? '1 yıl'
        : null;

      const method = /noter/.test(s)
        ? 'noter aracılığıyla yazılı olarak'
        : /bizzat/.test(s)
        ? 'şubeye bizzat gidip yazılı olarak'
        : /yazılı/.test(s)
        ? 'yazılı olarak'
        : null;

      const severity = !days && (!hours || hours <= 48) ? 'high' : 'medium';

      let plainTurkish;
      if (hours) {
        plainTurkish = `Dönem bitimine ${hours} saat kala iptal etmezseniz abonelik${
          local.localAmount ? ` ${formatTRY(local.localAmount)} bedelle` : ''
        } otomatik yenilenir.`;
      } else if (days && method && renewDuration) {
        plainTurkish = `Süre bitiminden en az ${days} gün önce ${method} iptal bildirimi yapmazsanız sözleşme ${renewDuration} daha otomatik uzar.`;
      } else if (days && renewDuration) {
        plainTurkish = `Bitişten ${days} gün önce iptal talebi iletmezseniz paketiniz ${renewDuration} süreyle otomatik yenilenir.`;
      } else if (days) {
        plainTurkish = `Süre dolmadan ${days} gün önce iptal bildirimi yapılmazsa sözleşme kendiliğinden devam eder.`;
      } else if (renewDuration) {
        plainTurkish = `İptal talebi oluşturmadığınız sürece sözleşme her dönem sonunda ${renewDuration} daha otomatik yenilenir.`;
      } else {
        plainTurkish =
          'Siz ayrıca iptal etmediğiniz sürece sözleşme kendiliğinden yeni bir döneme uzar.';
      }

      let consequence;
      const renewMonths = local.localYears ? local.localYears * 12 : local.localMonths || null;
      const annualCost =
        local.localAmount && local.isAnnualLocal
          ? local.localAmount
          : ctx.annualAmount
          ? ctx.annualAmount
          : ctx.monthlyAmount && renewMonths
          ? ctx.monthlyAmount * renewMonths
          : null;

      if (hours && annualCost) {
        consequence = `Dar tutulan ${hours} saatlik iptal penceresini kaçırırsanız hesabınızdan otomatik olarak ${formatTRY(
          annualCost
        )} tutarında yeni dönem ücreti tahsil edilir.`;
      } else if (hours) {
        consequence = `Çok kısa olan ${hours} saatlik iptal süresini kaçırmanız halinde istemediğiniz yeni bir ödeme dönemine bağlanırsınız.`;
      } else if (days && annualCost) {
        consequence = `Son ${days} günlük iptal süresini 1 gün bile kaçırırsanız sözleşme ${
          renewDuration || 'yeni dönem için'
        } uzar ve yaklaşık ${formatTRY(annualCost)} yeni ödeme yükümlülüğü doğar.`;
      } else if (days) {
        consequence = `Bitişten ${days} gün önce iptal bildirimi yapmayı unutursanız istemediğiniz yeni bir sözleşme dönemine bağlanırsınız.`;
      } else {
        consequence =
          'İhbar süresi net sınırlandırılmadığı için farkında olmadan yeni bir ödeme dönemine bağlanma riski doğurur.';
      }

      const counterProposal =
        'Sözleşme dönem sonunda kullanıcının açık onayı olmadan kendiliğinden uzamaz; yenileme öncesinde en az 15 gün önce e-posta ile hatırlatma yapılır ve dijital kanalla kolayca iptal edilebilir.';

      return { severity, plainTurkish, consequence, counterProposal };
    },
  },

  // 4. VERİ PAYLAŞIMI (Kırmızı / Sarı)
  {
    id: 'data_privacy',
    category: 'privacy',
    ruleLabel: 'Veri & Gizlilik Paylaşımı Kuralı',
    keywordExtractor:
      /(üçüncü\s+taraf(?:larla|lara)?|iş\s+ortakları(?:yla)?|grup\s+şirketleri(?:ne)?|konum\s+verisi|rehber\s+erişimi|reklam|profilleme|pazarlama|devredilebilir|paylaşılabilir|anonimleştirilerek\s+saklan)/i,
    pattern:
      /((?:iş\s+ortakları|üçüncü\s+taraf|grup\s+şirketleri)[^.;\n]*(?:paylaşılır|paylaşılabilir|devredilir|devredilebilir|aktarılır|satılır)|reklam[^.;\n]*(?:paylaşılır|paylaşılabilir|satılır|devredilir)|(?:konum\s+verisi|rehber\s+erişimi)[^.;\n]*(?:toplayabilir|aktarılır|devredilebilir|paylaşılır)|anonimleştirilerek\s+saklanabilir|anonimleştirilerek\s+saklanabileceği)/i,
    evaluate(sentence) {
      const s = sentence.toLocaleLowerCase('tr-TR');

      const hasThirdParty =
        /(iş\s+ortakları|üçüncü\s+taraf|grup\s+şirketleri|reklam|pazarlama|satılır|devredil)/.test(
          s
        );
      const hasLocation = /konum\s+verisi/.test(s);
      const hasContacts = /rehber\s+erişimi/.test(s);
      const hasRetention = /anonimleştirilerek\s+saklan/.test(s);

      const severity = hasThirdParty || hasLocation || hasContacts ? 'high' : 'medium';

      let plainTurkish;
      if (hasLocation && hasContacts) {
        plainTurkish =
          'Uygulama arka planda konumunuzu ve telefon rehberinizi toplayıp başka şirketlere aktarabilir.';
      } else if (hasLocation) {
        plainTurkish =
          'Uygulama konum verilerinizi toplayarak üçüncü taraflara veya grup şirketlerine aktarabilir.';
      } else if (hasContacts) {
        plainTurkish =
          'Cihazınızdaki rehber kayıtlarına erişilerek bu veriler dış taraflarla paylaşılabilir.';
      } else if (hasThirdParty) {
        plainTurkish =
          'Kişisel verileriniz reklam, profilleme veya ticari amaçlarla iş ortakları ve üçüncü taraflarla paylaşılabilir.';
      } else if (hasRetention) {
        plainTurkish =
          'Hesabınızı silseniz bile verileriniz anonimleştirilerek süresiz olarak sistemde tutulmaya devam edebilir.';
      } else {
        plainTurkish =
          'Kişisel verileriniz temel hizmetin dışındaki amaçlarla dış taraflara aktarılabilir.';
      }

      let consequence;
      if (hasLocation || hasContacts) {
        consequence =
          'Hareket geçmişiniz ve rehberinizdeki kişilerin bilgileri uygulamanın temel işlevi dışında başka şirketlerin erişimine açılır.';
      } else if (hasThirdParty) {
        consequence =
          'Kişisel bilgileriniz üzerinden tanımadığınız dış firmalardan hedefli reklam, profilleme ve ticari iletişim alma riskiniz artar.';
      } else {
        consequence =
          'Saklama süresi için üst sınır belirtilmediğinden hesabı kapatsanız dahi verileriniz ticari analiz havuzunda kalmaya devam eder.';
      }

      let counterProposal;
      if (hasLocation || hasContacts) {
        counterProposal =
          'Konum ve rehber gibi hassas veriler yalnızca kullanıcının açık rızasıyla ve temel hizmet için zorunlu teknik alt yüklenicilerle sınırlı işlenir; grup şirketlerine devredilmez.';
      } else if (hasRetention) {
        counterProposal =
          'Kullanıcı hesabını sildiğinde tüm kişisel veriler ve türetilmiş kayıtlar yasal saklama yükümlülükleri haricinde en geç 30 gün içinde kalıcı olarak silinir.';
      } else {
        counterProposal =
          'Kişisel veriler açık rıza olmaksızın reklam, profilleme veya pazarlama amacıyla iş ortakları ve üçüncü taraflarla paylaşılmaz; yalnızca temel hizmetin ifası için işlenir.';
      }

      return { severity, plainTurkish, consequence, counterProposal };
    },
  },
];

function buildProtectiveClauseInfo(clauseObj) {
  const s = clauseObj.text.toLocaleLowerCase('tr-TR');
  const matchedTerms = [
    ...extractMatchedKeywords(clauseObj.text, PROTECTIVE_RIGHT_REGEX),
    ...extractMatchedKeywords(clauseObj.text, NEGATION_VERB_REGEX),
  ].slice(0, 3);

  let plainTurkish;
  let tag = 'Kullanıcı Lehine';

  if (/şifreli(?:\s+olarak)?\s+saklanır|şifrelenerek\s+saklanır|şifrelenir/i.test(s)) {
    tag = 'Güvenli Saklama';
    plainTurkish = 'Hassas hesap ve şifre bilgileriniz şifrelenerek güvenli biçimde korunur.';
  } else if (
    /(dilediği\s+zaman\s+(?:sonlandırabilir|iptal\s+edebilir)|hiçbir\s+gerekçe\s+göstermeden|abonel(?:iği|iğini)\s+iptal\s+et)/i.test(
      s
    )
  ) {
    tag = 'Özgür İptal Hakkı';
    plainTurkish =
      'Kullanıcı ek bir ceza ödemeden aboneliğini kendi isteğiyle sonlandırabilir.';
  } else if (
    /(cayma\s+bedeli|cezai\s+şart|erken\s+fesih|ceza)[^.;\n]*(uygulanmaz|alınmaz|tahsil\s+edilmez|yoktur|ödenmez)/i.test(
      s
    ) &&
    /(iade\s+edilir|geri\s+ödenir)/i.test(s)
  ) {
    tag = 'Ceza Yok & İade Var';
    plainTurkish = 'İptal halinde ceza kesilmez; kullanılmayan günlerin ücreti geri ödenir.';
  } else if (
    /(cayma\s+bedeli|cezai\s+şart|erken\s+fesih|kayıt\s+ücreti|ek\s+ücret)[^.;\n]*(uygulanmaz|alınmaz|tahsil\s+edilmez|yoktur|ödenmez|bulunmamaktadır)/i.test(
      s
    )
  ) {
    tag = 'Ek Ücret / Ceza Yok';
    plainTurkish = 'Bu madde kapsamında kullanıcıdan cayma bedeli veya ek ceza tahsil edilmez.';
  } else if (
    /(üçüncü\s+taraf|iş\s+ortakları|reklam|pazarlama|kişisel\s+veri|veriler)[^.;\n]*(paylaşılmaz|satılmaz|devredilmez|aktarılmaz|kullanılmaz)/i.test(
      s
    )
  ) {
    tag = 'Veri Koruması';
    plainTurkish =
      'Kişisel veriler reklam, profilleme veya üçüncü taraflara satış amacıyla kullanılmaz.';
  } else if (/(otomatik[^.;\n]*yenilenmez|kendiliğinden[^.;\n]*uzamaz|uzamaz|yenilenmez)/i.test(s)) {
    tag = 'Otomatik Yenileme Yok';
    plainTurkish =
      'Kullanıcının açık onayı olmadan sözleşme veya abonelik kendiliğinden uzamaz.';
  } else if (/(sabit\s+fiyat|değiştirilemez|güncellenemez|artırılamaz)/i.test(s)) {
    tag = 'Fiyat Güvencesi';
    plainTurkish =
      'Sözleşme dönemi boyunca ücret sabit kalır ve kullanıcının onayı olmadan artırılamaz.';
  } else if (/tüketici\s+hakem\s+heyeti/i.test(s)) {
    tag = 'Yasal Hak Güvencesi';
    plainTurkish =
      'Uyuşmazlık halinde kullanıcının Tüketici Hakem Heyeti ve yasal başvuru hakları korunur.';
  } else if (/(iade\s+edilir|geri\s+ödenir)/i.test(s)) {
    tag = 'İade Güvencesi';
    plainTurkish = 'İptal veya ayrılma durumunda hak edilen tutar kullanıcıya geri ödenir.';
  } else {
    plainTurkish =
      'Bu madde kullanıcı aleyhine ek bir yaptırım veya tek taraflı kısıtlama getirmez.';
  }

  return {
    id: `protective_${clauseObj.start}`,
    category: 'protective',
    categoryLabel: tag,
    severity: 'safe',
    originalSentence: clauseObj.text,
    plainTurkish,
    consequence:
      'Bu madde mevcut haliyle kullanıcıyı korur; tek başına ek mali veya hukuki yükümlülük doğurmaz.',
    triggerReason: {
      ruleLabel: 'Olumsuzluk / Koruyucu Hak Koruması',
      matchedTerms,
      summary:
        matchedTerms.length > 0
          ? `Koruyucu ifadeler: ${matchedTerms.map((t) => `"${t}"`).join(', ')}`
          : 'Kullanıcı lehine koruyucu polarite tespit edildi.',
    },
    start: clauseObj.start,
    end: clauseObj.end,
  };
}

/**
 * ============================================================================
 * C) SÖZLEŞME TÜRÜ ALGILAMA & 3 MADDELİK KONTROL LİSTESİ
 * ============================================================================
 */
const CONTRACT_TYPE_CONFIGS = {
  rent: {
    id: 'rent',
    label: 'Kira Sözleşmesi',
    checklist: [
      'Depozito tutarını ve teslim durumunu yazılı tutanakla kayıt altına al.',
      'Elektrik, su ve doğalgaz sayaç fotoğraflarını teslim günü çek.',
      'Yıllık kira artış maddesinde resmi TÜFE tavanının yazdığından emin ol.',
    ],
  },
  subscription: {
    id: 'subscription',
    label: 'Abonelik / Üyelik',
    checklist: [
      'Taahhüt bitiş tarihinden 20 gün öncesine takvim hatırlatıcısı kur.',
      'İptal başvurusunu yazılı yapıp ekran görüntüsü veya belge numarası sakla.',
      'Otomatik kart çekimini kapatma/iptal etme kanalını önceden doğrula.',
    ],
  },
  privacy: {
    id: 'privacy',
    label: 'Mobil Gizlilik Metni',
    checklist: [
      'Konum, rehber ve arka plan izinlerini cihaz ayarlarından "Yalnızca Kullanırken" yap.',
      'Reklam ve üçüncü taraf pazarlama onay kutularını işaretlemeden devam et.',
      'Hesap silme talebi sonrası veri silme süresini destek ekibine sor.',
    ],
  },
  education: {
    id: 'education',
    label: 'Kurs / Eğitim Kaydı',
    checklist: [
      'Ders programı, toplam saat ve eğitmen taahhüdünü yazılı olarak iste.',
      'İlk hafta deneme / cayma hakkı koşulunu sözleşmeye eklet.',
      'Ödeme makbuzlarını ve taksit planını kayıt anında arşivle.',
    ],
  },
  credit: {
    id: 'credit',
    label: 'Kredi / Taksitli Alışveriş',
    checklist: [
      'Toplam geri ödeme tutarını ve yıllık maliyet oranını (YMO) kalem kalem kontrol et.',
      'İsteğe bağlı ek sigorta veya destek paketlerinin zorunlu olmadığını teyit et.',
      'Erken kapama indirimi/masrafı şartını yazılı örnek hesapla iste.',
    ],
  },
  ecommerce: {
    id: 'ecommerce',
    label: 'E-Ticaret / İade Şartları',
    checklist: [
      'Kargoyu teslim alırken kutu açılışını kısa video ile kaydet.',
      '14 günlük yasal cayma hakkı ve ücretsiz iade kargo kodunu kontrol et.',
      'Sipariş onayı ve fatura PDF dosyasını dijital olarak sakla.',
    ],
  },
  general: {
    id: 'general',
    label: 'Genel Sözleşme',
    checklist: [
      'Tüm tutar, süre ve tarihlerin boş bırakılmadan net yazıldığını kontrol et.',
      'Sözlü verilen vaatlerin tamamını imzadan önce yazılı metne eklet.',
      'İmzalı nüshanın tarihli bir kopyasını veya fotoğrafını sakla.',
    ],
  },
};

export function detectContractType(text) {
  const s = (text || '').toLocaleLowerCase('tr-TR');
  if (/(kira\s+sözleşmesi|kiralayan|kiracı|taşınmaz|depozito)/.test(s)) {
    return CONTRACT_TYPE_CONFIGS.rent;
  }
  if (/(müfredat|kurs|eğitim\s+programı|devamsızlık|öğrenci)/.test(s)) {
    return CONTRACT_TYPE_CONFIGS.education;
  }
  if (/(erken\s+kapama|gecikme\s+faizi|finansman|kredi|taksit\s+planı)/.test(s)) {
    return CONTRACT_TYPE_CONFIGS.credit;
  }
  if (/(mesafeli\s+satış|açılmış\s+kutu|kargo|sipariş|alıcı|satıcı)/.test(s)) {
    return CONTRACT_TYPE_CONFIGS.ecommerce;
  }
  if (
    /(gizlilik\s+politikası|konum\s+verisi|rehber\s+erişimi|anonimleştirilerek|kişisel\s+verilerinizin)/.test(
      s
    ) &&
    !/(aylık\s+(?:üyelik|abonelik|kira)|taahhüt)/.test(s)
  ) {
    return CONTRACT_TYPE_CONFIGS.privacy;
  }
  if (/(abonelik|üyelik|spor\s+salonu|paketiniz|taahhüt)/.test(s)) {
    return CONTRACT_TYPE_CONFIGS.subscription;
  }
  return CONTRACT_TYPE_CONFIGS.general;
}

/**
 * ============================================================================
 * D) "METİNDE NE EKSİK?" (MUALLAK MADDE DEDEKTÖRÜ)
 * ============================================================================
 */
export function detectMissingProtections(text, findings, ctx, contractType) {
  const s = (text || '').toLocaleLowerCase('tr-TR');
  const missing = [];
  const categories = new Set(findings.map((f) => f.category));

  if (categories.has('penalty') && !/üst\s+sınır|en\s+fazla|azami/i.test(s)) {
    missing.push('Cayma bedeli veya cezai şart için makul üst sınır belirtilmemiş.');
  }

  if (categories.has('unilateral') && !/(tüfe|üfe|en\s+fazla\s*%|tavan\s+oran)/i.test(s)) {
    missing.push('Ücret veya koşul değişikliği için resmi tavan oranı (ör. TÜFE) yok.');
  }

  if (
    (categories.has('renewal') || contractType.id === 'subscription') &&
    !/(e-posta|uygulama\s+içi|online\s+iptal|abonel(?:iği|iğini)\s+iptal\s+et)/i.test(s)
  ) {
    missing.push('İptal başvurusu için kolay dijital kanal (e-posta / uygulama içi) yazılmamış.');
  }

  if (
    (categories.has('privacy') || contractType.id === 'privacy') &&
    !/(en\s+geç\s+\d+\s+gün\s+içinde\s+silin|saklama\s+süresi\s*:\s*\d+|kalıcı\s+olarak\s+silinir)/i.test(
      s
    )
  ) {
    missing.push('Kişisel verilerin silinme veya saklama üst süresi netleştirilmemiş.');
  }

  if (
    (contractType.id === 'ecommerce' || contractType.id === 'education') &&
    !/(14\s*gün\s+içinde\s+iade|iade\s+süresi)/i.test(s)
  ) {
    missing.push('İade veya geri ödeme süresi (ör. 14 gün içinde) metinde yer almıyor.');
  }

  if (findings.length > 0 && !/tüketici\s+hakem\s+heyeti|mahkeme|arabulucu/i.test(s)) {
    missing.push('Uyuşmazlık halinde başvurulacak yetkili merci (ör. Tüketici Hakem Heyeti) yok.');
  }

  return missing.slice(0, 4);
}

/**
 * ============================================================================
 * E) PARA & TARİH ÇIKARIMI (METİN TÜRÜNE DUYARLI)
 * ============================================================================
 */
export function extractFinancialAndDateContext(text) {
  const lower = text.toLocaleLowerCase('tr-TR');

  let monthlyAmount = null;
  const monthlyPatterns = [
    /aylık\s+(?:kira|üyelik|abonelik|hizmet|ödeme)?\s*(?:bedeli|ücreti|tutarı)?\s*(?:[:\-]?\s*)?(\d{1,3}(?:\.\d{3})*(?:,\d+)?|\d+(?:,\d+)?)\s*(?:tl|₺)/i,
    /(\d{1,3}(?:\.\d{3})*(?:,\d+)?|\d+(?:,\d+)?)\s*(?:tl|₺)\s*(?:\/\s*ay|aylık)/i,
  ];
  for (const pat of monthlyPatterns) {
    const m = text.match(pat);
    if (m) {
      monthlyAmount = parseTurkishNumber(m[1]);
      break;
    }
  }

  let annualAmount = null;
  const annualPatterns = [
    /yıllık\s+(?:üyelik|abonelik|hizmet|yenileme|kira)?\s*(?:bedeli|ücreti|tutarı)?\s*(?:[:\-]?\s*)?(\d{1,3}(?:\.\d{3})*(?:,\d+)?|\d+(?:,\d+)?)\s*(?:tl|₺)/i,
    /(\d{1,3}(?:\.\d{3})*(?:,\d+)?|\d+(?:,\d+)?)\s*(?:tl|₺)\s*(?:\/\s*yıl|yıllık)/i,
  ];
  for (const pat of annualPatterns) {
    const m = text.match(pat);
    if (m) {
      annualAmount = parseTurkishNumber(m[1]);
      break;
    }
  }

  const allMoneyMatches = [
    ...text.matchAll(/(\d{1,3}(?:\.\d{3})*(?:,\d+)?|\d+(?:,\d+)?)\s*(?:tl|₺)/gi),
  ].map((m) => ({ raw: m[0].trim(), value: parseTurkishNumber(m[1]) }));

  if (
    !monthlyAmount &&
    !annualAmount &&
    allMoneyMatches.length > 0 &&
    /aylık|kira|abonelik|üyelik/i.test(text)
  ) {
    monthlyAmount = allMoneyMatches[0].value;
  }

  const hasFinancialSignal =
    Boolean(monthlyAmount) ||
    Boolean(annualAmount) ||
    allMoneyMatches.length > 0 ||
    /\b(kira|depozito|taahhüt|abonelik|üyelik|cayma\s+bedeli|cezai\s+şart|fatura|taksit|kredi|sipariş|kayıt\s+ücreti)\b/i.test(
      lower
    );

  let commitmentMonths = null;
  let commitmentText = null;
  const commitMonthMatch = text.match(/(\d+)\s*ay\s*(?:taahhüt|süreyle|süreli|boyunca|taksit)/i);
  const commitYearMatch = text.match(/(\d+)\s*yıl\s*(?:taahhüt|süreyle|süreli)/i);
  if (commitMonthMatch) {
    commitmentMonths = parseInt(commitMonthMatch[1], 10);
    commitmentText = `${commitmentMonths} ay`;
  } else if (commitYearMatch) {
    commitmentMonths = parseInt(commitYearMatch[1], 10) * 12;
    commitmentText = `${commitYearMatch[1]} yıl`;
  }

  let renewalPeriod = null;
  const hasNegatedRenewal = /\b(?:uzamaz|yenilenmez)\b/i.test(lower);
  if (!hasNegatedRenewal) {
    const renewMatch =
      text.match(/(\d+)\s*(yıl|ay)\s*(?:daha|süreyle)?\s*(?:otomatik|kendiliğinden)/i) ||
      text.match(
        /(?:otomatik|kendiliğinden)[^.\n]*?(\d+)\s*(yıl|ay)\s*(?:daha|süreyle)?\s*(?:uzar|yenilenir)/i
      ) ||
      text.match(
        /(?:otomatik|kendiliğinden)\s*(?:olarak)?\s*(?:yenilenir|uzar)[^.\n]*?(\d+)\s*(yıl|ay)/i
      );
    if (renewMatch) {
      renewalPeriod = `${renewMatch[1]} ${renewMatch[2].toLocaleLowerCase('tr-TR')}`;
    } else if (/otomatik\s*(?:olarak)?\s*yenilenir|kendiliğinden[^.\n]*uzar/i.test(text)) {
      renewalPeriod = 'Otomatik yenileme';
    }
  }

  let noticeDays = null;
  const noticeMatch = text.match(/(\d+)\s*gün\s*önce/i);
  if (noticeMatch) {
    noticeDays = parseInt(noticeMatch[1], 10);
  }

  let noticeHours = null;
  const hourNoticeMatch = text.match(/(\d+)\s*saat\s*(?:önce|içinde|kala)/i);
  if (hourNoticeMatch) {
    noticeHours = parseInt(hourNoticeMatch[1], 10);
  }

  let penaltyMonths = null;
  let remainingMonthsPenalty = false;
  let halfRemainingPenalty = false;
  let noRefundDeposit = false;

  if (hasFinancialSignal) {
    halfRemainingPenalty = /kalan\s+ayların\s+yarısı/i.test(lower);
    remainingMonthsPenalty = /kalan\s+(?:ayların|taksitlerin)\s+(?:tamamı|toplam)/i.test(lower);
    noRefundDeposit = HARMFUL_NEGATION_REGEX.test(lower);

    const penaltyClauseExists =
      !isNegatedForCategory(text, 'penalty') ||
      remainingMonthsPenalty ||
      halfRemainingPenalty ||
      noRefundDeposit;

    if (penaltyClauseExists) {
      const penaltyMonthMatch = text.match(
        /(\d+)\s*aylık\s*(?:kira|üyelik|abonelik|ücret)\s*(?:bedeli|tutarı)?/i
      );
      if (penaltyMonthMatch) {
        penaltyMonths = parseInt(penaltyMonthMatch[1], 10);
      }
    }
  }

  const dateRegex =
    /(\b\d{1,2}[./]\d{1,2}[./]\d{4}\b|\b\d{1,2}\s+(?:Ocak|Şubat|Mart|Nisan|Mayıs|Haziran|Temmuz|Ağustos|Eylül|Ekim|Kasım|Aralık)\s+\d{4}\b)/gi;
  const dates = [...text.matchAll(dateRegex)].map((m) => m[1]);

  let monthlyCostDisplay = null;
  if (monthlyAmount) {
    const total = commitmentMonths ? monthlyAmount * commitmentMonths : null;
    monthlyCostDisplay = total
      ? `${formatTRY(monthlyAmount)} / ay (${formatTRY(total)})`
      : `${formatTRY(monthlyAmount)} / ay`;
  } else if (annualAmount) {
    monthlyCostDisplay = `${formatTRY(annualAmount)} / yıl`;
  } else if (allMoneyMatches.length > 0) {
    monthlyCostDisplay = formatTRY(allMoneyMatches[0].value);
  }

  let extraFeesDisplay = null;
  if (hasFinancialSignal) {
    const earlyClosePct = text.match(/%\s*(\d+(?:[.,]\d+)?)\s*(?:oranında\s+)?erken\s+kapama/i);
    if (penaltyMonths && monthlyAmount) {
      extraFeesDisplay = `${formatTRY(penaltyMonths * monthlyAmount)} (${penaltyMonths} aylık)${
        noRefundDeposit ? ' + iade yok' : ''
      }`;
    } else if (penaltyMonths) {
      extraFeesDisplay = `${penaltyMonths} aylık bedel cezai şart`;
    } else if (halfRemainingPenalty) {
      extraFeesDisplay = 'Kalan ayların yarısı (cayma bedeli)';
    } else if (remainingMonthsPenalty) {
      extraFeesDisplay =
        monthlyAmount && commitmentMonths
          ? `Kalan aylar (maks. ${formatTRY(monthlyAmount * commitmentMonths)})`
          : 'Kalan taahhüt ayları';
    } else if (earlyClosePct) {
      extraFeesDisplay = `%${earlyClosePct[1]} erken kapama masrafı`;
    } else if (noRefundDeposit) {
      extraFeesDisplay = /depozito/i.test(lower)
        ? 'Depozito iade edilmez'
        : 'Ödenen ücret iade edilmez';
    } else if (
      /(?:cayma\s+bedeli|cezai\s+şart|kayıt\s+ücreti|ek\s+ücret)[^.;\n]*(?:uygulanmaz|alınmaz|yoktur|tahsil\s+edilmez)/i.test(
        lower
      )
    ) {
      extraFeesDisplay = 'Ek ücret / cayma bedeli yok';
    }
  }

  let cancelDeadlineDisplay = null;
  if (noticeHours) {
    cancelDeadlineDisplay = `${noticeHours} saat içinde / önceden iptal`;
  } else if (noticeDays) {
    const method = /noter/i.test(text)
      ? 'noter yazılı'
      : /bizzat/i.test(text)
      ? 'şube yazılı'
      : /yazılı/i.test(text)
      ? 'yazılı'
      : 'bildirim';
    cancelDeadlineDisplay = `${noticeDays} gün önce (${method})`;
  } else if (
    /dilediği\s+zaman\s+(?:sonlandırabilir|iptal\s+edebilir)|ücretsiz\s+iptal/i.test(lower)
  ) {
    cancelDeadlineDisplay = 'İstenildiği zaman ücretsiz iptal';
  }

  let commitmentEndDisplay = null;
  const parts = [];
  if (commitmentText) parts.push(commitmentText);
  if (dates.length > 0) parts.push(dates[0]);
  if (renewalPeriod) parts.push(`${renewalPeriod} oto.`);
  else if (hasNegatedRenewal) parts.push('Otomatik yenileme yok');
  if (parts.length > 0) {
    commitmentEndDisplay = parts.join(' • ');
  }

  return {
    monthlyAmount,
    annualAmount,
    commitmentMonths,
    commitmentText,
    renewalPeriod,
    noticeDays,
    noticeHours,
    penaltyMonths,
    remainingMonthsPenalty,
    halfRemainingPenalty,
    noRefundDeposit,
    dates,
    card: {
      monthlyCost: monthlyCostDisplay,
      extraFees: extraFeesDisplay,
      cancelDeadline: cancelDeadlineDisplay,
      commitmentEnd: commitmentEndDisplay,
    },
  };
}

function buildCounterpartyQuestions(findings, ctx) {
  if (findings.length === 0) return [];

  const categoriesFound = new Set(findings.map((f) => f.category));
  const questions = [];

  if (categoriesFound.has('penalty')) {
    if (ctx.penaltyMonths) {
      questions.push(
        `Erken çıkış durumunda uygulanan ${ctx.penaltyMonths} aylık cezai şartı makul bir üst sınırla (örneğin 1 aylık bedel) sınırlandırabilir veya karşılıklı anlaşmayla kaldırabilir miyiz?`
      );
    } else if (ctx.remainingMonthsPenalty || ctx.halfRemainingPenalty) {
      questions.push(
        'Taahhüt süresinden önce ayrılmam gerekirse, kalan aylar üzerinden cayma bedeli yerine yalnızca o güne kadar sağlanan indirim tutarını ödeyerek iptal edebilir miyim?'
      );
    } else {
      questions.push(
        'Erken fesih, iade veya cayma durumunda ödeyeceğim maksimum tutarı sözleşmeye net bir üst sınır olarak yazabilir miyiz?'
      );
    }
  }

  if (categoriesFound.has('unilateral')) {
    const hasPriceUnilateral = findings.some(
      (f) =>
        f.category === 'unilateral' &&
        /(?:^|[^\p{L}])(ücret\p{L}*|fiyat\p{L}*|tarife\p{L}*|kira\p{L}*|bedel\p{L}*|komisyon\p{L}*|zam(?:m\p{L}*|lar\p{L}*)?)(?=$|[^\p{L}])/iu.test(
          f.originalSentence
        )
    );
    questions.push(
      hasPriceUnilateral
        ? 'Fiyat veya sözleşme şartlarında yapılacak değişiklikler için en az 30 gün önceden yazılı bildirim ve artışa resmi bir üst sınır (örneğin TÜFE) ekleyebilir miyiz?'
        : 'Gizlilik politikası ve kullanım koşullarındaki değişiklikler için en az 30 gün önceden yazılı bildirim ve onay vermemem halinde cezasız cayma hakkı ekleyebilir miyiz?'
    );
  }

  if (categoriesFound.has('renewal')) {
    if (ctx.noticeDays) {
      questions.push(
        `Sözleşmenin otomatik yenilenmemesi için ${ctx.noticeDays} gün önceden e-posta veya dijital kanalla kolayca iptal bildirimi yapabileceğimi maddeye ekleyebilir miyiz?`
      );
    } else if (ctx.noticeHours) {
      questions.push(
        `${ctx.noticeHours} saatlik iptal penceresi yerine en az 15 gün önceden hatırlatma yapılmasını ve açık onayım olmadan otomatik yenilenmemesini talep edebilir miyim?`
      );
    } else {
      questions.push(
        'Süre bitiminde sözleşmenin benim açık onayım olmadan otomatik yenilenmemesini sözleşmeye yazabilir miyiz?'
      );
    }
  }

  if (categoriesFound.has('privacy')) {
    questions.push(
      'Verilerimin reklam/pazarlama amacıyla üçüncü taraflarla paylaşılmasına ve arka planda konum/rehber erişimine onay vermeden temel hizmeti kullanabilir miyim?'
    );
    if (questions.length < 3) {
      questions.push(
        'Hesabımı sildiğimde tüm kişisel verilerimin ve türetilmiş kayıtların en geç 30 gün içinde kalıcı olarak silineceğini taahhüt ediyor musunuz?'
      );
    }
  }

  return questions.slice(0, 3);
}

/**
 * Gizlilik / izin metinleri için 4'lü İzin Matrisi şeridi üretir.
 */
function buildPermissionMatrix(findings, contractType) {
  const hasPrivacyFindings = findings.some((f) => f.category === 'privacy');
  if (contractType.id !== 'privacy' && !hasPrivacyFindings) return null;

  const findMatchId = (regex) => {
    const hit = findings.find((f) => regex.test(f.originalSentence));
    return hit ? hit.id : null;
  };

  return [
    {
      id: 'location',
      label: 'Konum',
      findingId: findMatchId(/konum/i),
    },
    {
      id: 'contacts',
      label: 'Rehber',
      findingId: findMatchId(/rehber/i),
    },
    {
      id: 'ads',
      label: 'Reklam/Profilleme',
      findingId: findMatchId(/reklam|profilleme|pazarlama|üçüncü\s+taraf|iş\s+ortakları/i),
    },
    {
      id: 'retention',
      label: 'Saklama',
      findingId: findMatchId(/saklan|anonimleştir|hesabını\s+sil/i),
    },
  ];
}

/**
 * ============================================================================
 * ANA ANALİZ FONKSİYONU
 * ============================================================================
 */
export function analyzeContract(rawText) {
  const text = (rawText || '').trim();
  if (!text) {
    return {
      isEmpty: true,
      findings: [],
      protectiveClauses: [],
      highlights: [],
      permissionMatrix: null,
      redCount: 0,
      yellowCount: 0,
      overallRisk: 'low',
      contractType: CONTRACT_TYPE_CONFIGS.general,
      missingProtections: [],
      moneyAndDates: {
        monthlyCost: null,
        extraFees: null,
        cancelDeadline: null,
        commitmentEnd: null,
      },
      questions: [],
      sentenceCount: 0,
    };
  }

  const sentences = splitIntoSentences(rawText);
  const ctx = extractFinancialAndDateContext(rawText);
  const contractType = detectContractType(rawText);
  const findings = [];
  const protectiveClauses = [];
  const highlights = [];

  sentences.forEach((rawSentenceObj, sIdx) => {
    if (isStandaloneHeading(rawSentenceObj.text)) return;

    const sentenceObj = stripLeadingClauseHeader(rawSentenceObj);
    if (sentenceObj.text.length < 16) return;

    const clauses = splitClauseByExceptions(sentenceObj);

    clauses.forEach((clauseObj, cIdx) => {
      const cText = clauseObj.text;
      if (cText.length < 14) return;

      const { polarity } = evaluateClausePolarity(cText);
      let highestSeverityForClause = null;
      let primaryFindingId = null;

      if (polarity === 'risky') {
        for (const rule of RISK_RULES) {
          if (!rule.pattern.test(cText)) continue;
          if (isNegatedForCategory(cText, rule.category)) continue;

          const evaluated = rule.evaluate(cText, ctx);
          const matchedTerms = extractMatchedKeywords(cText, rule.keywordExtractor);
          const findingId = `${rule.id}_${sIdx}_${cIdx}`;

          findings.push({
            id: findingId,
            category: rule.category,
            categoryLabel: RISK_CATEGORIES[rule.category].label,
            severity: evaluated.severity,
            polarity: 'risky',
            originalSentence: cText,
            plainTurkish: evaluated.plainTurkish,
            consequence: evaluated.consequence,
            counterProposal: evaluated.counterProposal,
            triggerReason: {
              ruleLabel: rule.ruleLabel,
              matchedTerms,
              summary:
                matchedTerms.length > 0
                  ? `Tetiklenen ifadeler: ${matchedTerms.map((t) => `"${t}"`).join(', ')}`
                  : `${rule.ruleLabel} ile eşleşti.`,
            },
            start: clauseObj.start,
            end: clauseObj.end,
          });

          if (evaluated.severity === 'high' || !highestSeverityForClause) {
            highestSeverityForClause = evaluated.severity;
            primaryFindingId = findingId;
          }
        }
      } else if (polarity === 'protective') {
        const protectiveItem = buildProtectiveClauseInfo(clauseObj);
        protectiveClauses.push(protectiveItem);
        highestSeverityForClause = 'safe';
        primaryFindingId = protectiveItem.id;
      }

      if (highestSeverityForClause) {
        highlights.push({
          start: clauseObj.start,
          end: clauseObj.end,
          severity: highestSeverityForClause,
          findingId: primaryFindingId,
        });
      }
    });
  });

  findings.sort((a, b) => {
    if (a.severity === b.severity) return a.start - b.start;
    return a.severity === 'high' ? -1 : 1;
  });

  const redCount = findings.filter((f) => f.severity === 'high').length;
  const yellowCount = findings.filter((f) => f.severity === 'medium').length;

  let overallRisk = 'low';
  if (redCount >= 1) {
    overallRisk = 'high';
  } else if (yellowCount >= 1) {
    overallRisk = 'medium';
  }

  const questions = buildCounterpartyQuestions(findings, ctx);
  const missingProtections = detectMissingProtections(rawText, findings, ctx, contractType);
  const permissionMatrix = buildPermissionMatrix(findings, contractType);

  return {
    isEmpty: false,
    findings,
    protectiveClauses,
    highlights,
    permissionMatrix,
    redCount,
    yellowCount,
    overallRisk,
    contractType,
    missingProtections,
    moneyAndDates: ctx.card,
    questions,
    sentenceCount: sentences.length,
  };
}

/**
 * ============================================================================
 * F) ESKİ / YENİ KARŞILAŞTIR (DIFF MODU)
 * ============================================================================
 */
export function compareContractVersions(oldText, newText) {
  const oldRes = analyzeContract(oldText);
  const newRes = analyzeContract(newText);

  const normalize = (str) =>
    str
      .toLocaleLowerCase('tr-TR')
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim();

  const oldSet = new Set(oldRes.findings.map((f) => `${f.category}::${normalize(f.originalSentence)}`));
  const newSet = new Set(newRes.findings.map((f) => `${f.category}::${normalize(f.originalSentence)}`));

  const newlyAddedRisks = newRes.findings.filter(
    (f) => !oldSet.has(`${f.category}::${normalize(f.originalSentence)}`)
  );
  const removedRisks = oldRes.findings.filter(
    (f) => !newSet.has(`${f.category}::${normalize(f.originalSentence)}`)
  );

  return {
    oldRed: oldRes.redCount,
    newRed: newRes.redCount,
    redDelta: newRes.redCount - oldRes.redCount,
    oldYellow: oldRes.yellowCount,
    newYellow: newRes.yellowCount,
    yellowDelta: newRes.yellowCount - oldRes.yellowCount,
    newlyAddedRisks,
    removedRisks,
  };
}

/**
 * Düz metin raporu ("Raporu Kopyala")
 */
export function formatReportText(result) {
  if (!result || result.isEmpty) return '';

  const riskLabelMap = { high: 'YÜKSEK RİSK', medium: 'ORTA RİSK', low: 'DÜŞÜK RİSK' };
  const lines = [
    '========================================',
    'SÖZLÜKKALKANI — SÖZLEŞME ÖN KONTROL RAPORU',
    '========================================',
    `Sözleşme Türü       : ${result.contractType?.label || 'Genel Sözleşme'}`,
    `Genel Risk Seviyesi : ${riskLabelMap[result.overallRisk]}`,
    `Kırmızı Maddeler    : ${result.redCount}`,
    `Sarı Maddeler       : ${result.yellowCount}`,
    `Koruyucu Maddeler   : ${result.protectiveClauses?.length || 0}`,
    '',
    '--- PARA & TARİH ÖZETİ ---',
    `• Toplam Maliyet / Aylık Tutar : ${result.moneyAndDates.monthlyCost || 'Metinde belirtilmemiş'}`,
    `• Ek Ücretler / Cezai Tutar    : ${result.moneyAndDates.extraFees || 'Metinde belirtilmemiş'}`,
    `• Son İptal / İhbar Süresi     : ${result.moneyAndDates.cancelDeadline || 'Metinde belirtilmemiş'}`,
    `• Taahhüt / Yenileme Kuralı    : ${result.moneyAndDates.commitmentEnd || 'Metinde belirtilmemiş'}`,
    '',
    '--- TESPİT EDİLEN RİSKLİ MADDELER ---',
  ];

  if (result.findings.length === 0) {
    lines.push('Riskli veya bağlayıcı tuzak madde tespit edilmedi.');
  } else {
    result.findings.forEach((f, i) => {
      const badge = f.severity === 'high' ? '[KIRMIZI - YÜKSEK RİSK]' : '[SARI - DİKKAT]';
      lines.push(`${i + 1}. ${badge} ${f.categoryLabel}`);
      lines.push(`   Alıntı: "${f.originalSentence}"`);
      lines.push(`   Sade Türkçesi: ${f.plainTurkish}`);
      lines.push(`   Kabul edersem ne olur?: ${f.consequence}`);
      lines.push('');
    });
  }

  if (result.missingProtections?.length > 0) {
    lines.push('--- METİNDE NE EKSİK? ---');
    result.missingProtections.forEach((m) => lines.push(`• ${m}`));
    lines.push('');
  }

  if (result.questions.length > 0) {
    lines.push('--- KARŞI TARAFA SORULACAK SORULAR ---');
    result.questions.forEach((q, i) => lines.push(`${i + 1}. ${q}`));
    lines.push('');
  }

  lines.push('Not: Hukuki danışmanlık değildir; avukatın yerini almaz. İmza öncesi ön kontrol aracıdır.');
  return lines.join('\n');
}

/**
 * Markdown (.md) Raporu ("Markdown İndir")
 */
export function formatMarkdownReport(result) {
  if (!result || result.isEmpty) return '';

  const riskLabelMap = { high: '🔴 Yüksek Risk', medium: '🟡 Orta Risk', low: '🟢 Düşük Risk' };
  const lines = [
    '# SözlükKalkanı — Sözleşme Ön Kontrol Raporu',
    '',
    `- **Sözleşme Türü:** ${result.contractType?.label || 'Genel Sözleşme'}`,
    `- **Genel Risk Seviyesi:** ${riskLabelMap[result.overallRisk]}`,
    `- **Kırmızı Madde:** ${result.redCount}`,
    `- **Sarı Madde:** ${result.yellowCount}`,
    `- **Koruyucu Madde:** ${result.protectiveClauses?.length || 0}`,
    '',
    '## Para & Tarih Özeti',
    '',
    '| Alan | Tespit Edilen Değer |',
    '| --- | --- |',
    `| Toplam Maliyet / Aylık Tutar | ${result.moneyAndDates.monthlyCost || 'Metinde belirtilmemiş'} |`,
    `| Ek Ücretler / Cezai Tutar | ${result.moneyAndDates.extraFees || 'Metinde belirtilmemiş'} |`,
    `| Son İptal / İhbar Süresi | ${result.moneyAndDates.cancelDeadline || 'Metinde belirtilmemiş'} |`,
    `| Taahhüt / Yenileme Kuralı | ${result.moneyAndDates.commitmentEnd || 'Metinde belirtilmemiş'} |`,
    '',
    '## Tespit Edilen Riskli Maddeler',
    '',
  ];

  if (result.findings.length === 0) {
    lines.push('Riskli veya bağlayıcı tuzak madde tespit edilmedi.', '');
  } else {
    result.findings.forEach((f, i) => {
      const icon = f.severity === 'high' ? '🔴 Yüksek Risk' : '🟡 Dikkat / Uyarı';
      lines.push(`### ${i + 1}. ${f.categoryLabel} (${icon})`);
      lines.push(`> "${f.originalSentence}"`, '');
      lines.push(`- **Sade Türkçesi:** ${f.plainTurkish}`);
      lines.push(`- **Bunu kabul edersem ne olur?:** ${f.consequence}`);
      if (f.triggerReason?.summary) lines.push(`- **Neden?:** ${f.triggerReason.summary}`);
      lines.push('');
    });
  }

  if (result.missingProtections?.length > 0) {
    lines.push('## Metinde Ne Eksik?', '');
    result.missingProtections.forEach((m) => lines.push(`- ${m}`));
    lines.push('');
  }

  if (result.questions.length > 0) {
    lines.push('## Karşı Tarafa Sorulacak Sorular', '');
    result.questions.forEach((q, i) => lines.push(`${i + 1}. ${q}`));
    lines.push('');
  }

  lines.push(
    '---',
    '*Not: Hukuki danışmanlık değildir; avukatın yerini almaz. İmza öncesi gözden kaçabilecek riskleri fark ettiren bir ön kontrol aracıdır.*'
  );
  return lines.join('\n');
}

/**
 * Gelişmiş "İtiraz / Revize E-postası Taslağı" (format: 'email' | 'whatsapp')
 */
export function formatRevisionEmail(result, format = 'email') {
  if (!result || result.isEmpty || result.findings.length === 0) return '';

  const categories = [...new Set(result.findings.map((f) => f.categoryLabel))];
  const summaryFacts = [];
  if (result.moneyAndDates?.monthlyCost) {
    summaryFacts.push(`Tutar: ${result.moneyAndDates.monthlyCost}`);
  }
  if (result.moneyAndDates?.extraFees) {
    summaryFacts.push(`Ek/Ceza: ${result.moneyAndDates.extraFees}`);
  }
  if (result.moneyAndDates?.cancelDeadline) {
    summaryFacts.push(`İptal/İhbar: ${result.moneyAndDates.cancelDeadline}`);
  }

  const factLine = summaryFacts.length > 0 ? `(${summaryFacts.join(' | ')})` : '';
  const bulletLines = result.questions.map((q, idx) => `${idx + 1}. ${q}`);
  const isPrivacyDoc =
    result.contractType?.id === 'privacy' ||
    result.findings.some((f) => f.category === 'privacy');

  const kvkkLine = isPrivacyDoc
    ? 'KVKK m. 7 ve m. 11 kapsamında; zorunlu olmayan veri işleme izni vermeden kullanım ve hesap kapatma halinde tüm kişisel verilerimin silme/anonimleştirme talebimin yazılı olarak teyit edilmesini rica ederim.'
    : null;

  if (format === 'whatsapp') {
    return [
      `Merhaba, ilettiğiniz ${
        result.contractType?.label?.toLocaleLowerCase('tr-TR') || 'sözleşme'
      } taslağını inceledim ${factLine}.`.trim(),
      'İmza öncesinde şu noktaları netleştirebilir miyiz?',
      '',
      ...bulletLines,
      ...(kvkkLine ? ['', kvkkLine] : []),
      '',
      'Yazılı olarak teyit edebilirseniz memnuniyetle devam edebiliriz. Teşekkürler.',
    ].join('\n');
  }

  return [
    `Konu: ${result.contractType?.label || 'Sözleşme'} Taslağı Hakkında Revize Talebi (${categories.join(', ')})`,
    '',
    'Merhaba,',
    '',
    `Paylaştığınız ${
      result.contractType?.label?.toLocaleLowerCase('tr-TR') || 'sözleşme'
    } metnini inceledim${
      factLine ? ` ${factLine}` : ''
    }. İmza sürecini karşılıklı güvenceyle tamamlamak adına aşağıdaki maddelerin netleştirilmesini ve güncellenmesini rica ediyorum:`,
    '',
    ...bulletLines,
    ...(kvkkLine ? ['', kvkkLine] : []),
    '',
    'Bu konularda yazılı mutabakat sağlamamız halinde imza sürecine memnuniyetle devam edebiliriz.',
    '',
    'İyi çalışmalar dilerim,',
    '[Adınız Soyadınız]',
  ].join('\n');
}
