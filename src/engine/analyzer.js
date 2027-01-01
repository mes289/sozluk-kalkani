/**
 * SözlükKalkanı — %100 İstemci Taraflı Deterministik Analiz Motoru (v5)
 *
 * Modüller:
 * 1. Offset ve satır numarası korumalı cümle/istisna parçalama (Evidence Linker)
 * 2. Negation & Polarity Guard (temiz sözleşmelerde 0 false positive)
 * 3. 5 Risk Kategorisi + Gizli Tuzak Skoru (0-100) + Şüpheli İfade Dedektifi ("Muallak Dil")
 * 4. Kırmızı Bayrak Okuyucu ("Ne anlama geliyor?", "Sorulması gereken soru", "Karşı Öneri")
 * 5. Kopyala-Yapıştır "Çerez & İzin" 3 sütunlu ayrıştırıcı
 * 6. Kabul Simülatörü ("Ya Evet Dersem?" — 1. Ay / 6. Ay / Çıkış-İptal)
 * 7. İki Metin Arası "Sertleşme Farkı" (Diff) & Karşılaştırmalı Teklif Kartı
 * 8. İptal & Cayma Penceresi entegrasyonu + E-posta / WhatsApp taslakları (hukuki uyarı ile)
 */

import { BUILTIN_RULE_PACK } from './rulePack.js';
import { calculateCancellationWindow } from './icsGenerator.js';
import { DOMAIN_EXTRA_RULES, getDomainProfile } from './domainProfiles.js';
import {
  ENGLISH_NEGATION_REGEX,
  MULTILINGUAL_RISK_RULES,
  analyzeObligationBalance,
  buildNegotiationTiers,
  detectContradictions,
  detectHiddenFeesAndLegalSignals,
  isEnglishNegated,
} from './forensics.js';

export const RISK_CATEGORIES = {
  unilateral: { id: 'unilateral', label: 'Tek Taraflı Yetki' },
  penalty: { id: 'penalty', label: 'Cezai Şart / Cayma' },
  renewal: { id: 'renewal', label: 'Otomatik Yenileme' },
  privacy: { id: 'privacy', label: 'Veri Paylaşımı' },
  jurisdiction: { id: 'jurisdiction', label: 'Yetki / Tahkim & Sorumluluk' },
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

function getLineNumberAtOffset(text, offset) {
  let line = 1;
  const limit = Math.min(offset, text.length);
  for (let i = 0; i < limit; i++) {
    if (text.charCodeAt(i) === 10) line += 1;
  }
  return line;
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
  const { text, start, end, lineNumber } = sentenceObj;
  const headerWithColon = text.match(/^(?:Madde\s+\d+\s*[-–:.]\s*[^:\n]{2,80}:\s*)/i);
  if (headerWithColon) {
    const prefixLen = headerWithColon[0].length;
    const body = text.slice(prefixLen).trim();
    if (body.length > 0) {
      const lead = text.slice(prefixLen).indexOf(body);
      return { text: body, start: start + prefixLen + lead, end, lineNumber };
    }
  }

  const bareMaddePrefix = text.match(/^(?:Madde\s+\d+\s*[-–:.]\s+)/i);
  if (bareMaddePrefix) {
    const prefixLen = bareMaddePrefix[0].length;
    const body = text.slice(prefixLen).trim();
    if (body.length > 0) {
      const lead = text.slice(prefixLen).indexOf(body);
      return { text: body, start: start + prefixLen + lead, end, lineNumber };
    }
  }

  return sentenceObj;
}

/**
 * Düz paragraflar dahil metni ".", "!", "?", ";" sınırlarından offset ve satır numarası koruyarak böler.
 */
export function splitIntoSentences(text) {
  const sentences = [];
  if (!text || !text.trim()) return sentences;

  const lineRegex = /[^\n]+/g;
  let lineMatch;

  while ((lineMatch = lineRegex.exec(text)) !== null) {
    const lineText = lineMatch[0];
    const lineStart = lineMatch.index;
    const lineNumber = getLineNumberAtOffset(text, lineStart);

    let cursor = 0;
    for (let i = 0; i < lineText.length; i++) {
      const ch = lineText[i];
      const isEndPunct = ch === '.' || ch === '!' || ch === '?' || ch === ';';
      if (!isEndPunct) continue;

      const prevChar = i > 0 ? lineText[i - 1] : '';
      const nextChar = i + 1 < lineText.length ? lineText[i + 1] : '';

      if (ch === '.' && /\d/.test(prevChar) && /\d/.test(nextChar)) {
        continue;
      }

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
            lineNumber,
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
          lineNumber,
        });
      }
    }
  }

  return sentences;
}

export function splitClauseByExceptions(sentenceObj) {
  const { text, start, lineNumber } = sentenceObj;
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
        lineNumber,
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
      lineNumber,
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
  /(?:^|[^\p{L}])(uygulanmaz|alınmaz|tahsil\s+edilmez|istenmez|ödenmez|paylaşılmaz|satılmaz|devredilmez|aktarılmaz|uzamaz|yenilenmez|değiştirilemez|güncellenemez|artırılamaz|yapılmaz|yoktur|bulunmamaktadır|kesilmez|kullanılmaz|saklanmaz|toplanmaz|talep\s+edilmez|yansıtılmaz)(?=$|[^\p{L}])/iu;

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
        /(?:cezai\s+şart|cayma\s+bedeli|erken\s+fesih|erken\s+iptal|erken\s+çıkış|tazminat|ceza|ek\s+ücret|kayıt\s+ücreti)[^.;\n]*(?:^|[^\p{L}])(?:uygulanmaz|alınmaz|tahsil\s+edilmez|istenmez|ödenmez|kesilmez|yoktur|bulunmamaktadır|talep\s+edilmez|yansıtılmaz)(?=$|[^\p{L}])/iu.test(
          s
        ) ||
        /(?:^|[^\p{L}])(?:uygulanmaz|alınmaz|tahsil\s+edilmez|istenmez|ödenmez|kesilmez|yoktur|bulunmamaktadır|yansıtılmaz)(?=$|[^\p{L}])/iu.test(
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

    case 'jurisdiction': {
      return /tüketici\s+hakem\s+heyeti[^.;\n]*(?:saklıdır|korunur|başvurabilir)/i.test(s);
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
  if (ENGLISH_NEGATION_REGEX.test(clauseText)) protectiveScore += 2;

  for (const rule of RISK_RULES) {
    if (rule.pattern.test(s) && !isNegatedForCategory(s, rule.category)) {
      riskScore += 3;
    }
  }
  for (const rule of DOMAIN_EXTRA_RULES) {
    if (rule.pattern.test(s) && !isNegatedForCategory(s, rule.category)) {
      riskScore += 3;
    }
  }
  for (const rule of MULTILINGUAL_RISK_RULES) {
    if (rule.pattern.test(clauseText) && !isEnglishNegated(clauseText)) {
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
      let suggestedQuestion;
      if (hasOpenedBox) {
        counterProposal =
          '6502 sayılı Kanun kapsamında 14 günlük cayma hakkı saklıdır; ürünün olağan kontrol amacıyla açılması iade hakkını ortadan kaldırmaz ve bedel 14 gün içinde iade edilir.';
        suggestedQuestion = 'Ürünü kontrol etmek için kutuyu açarsam 14 günlük iade hakkım korunuyor mu?';
      } else if (hasEarlyCloseFee || hasLateInterest) {
        counterProposal =
          'Tüketici borcu vadesinden önce kapatırsa yasal erken ödeme indirimi uygulanır; ek kapama masrafı alınmaz ve gecikme faizi yasal üst sınırı aşamaz.';
        suggestedQuestion = 'Borcu erken kapatırsam ek masraf yerine yasal faiz indirimi uygulanacak mı?';
      } else if (hasDeposit || penaltyMult) {
        counterProposal =
          'Kiracı en az 30 gün önceden yazılı bildirimle sözleşmeyi cezasız sonlandırabilir; taşınmazda hasar yoksa depozito eksiksiz iade edilir.';
        suggestedQuestion = 'Erken tahliyede cezai şartı kaldırıp depozito iadesini yazılı güvenceye alabilir miyiz?';
      } else {
        counterProposal =
          'Erken iptal halinde yalnızca o güne kadar fiilen sağlanan indirim tutarı talep edilir; kalan aylar için ek cezai şart uygulanmaz ve kullanılmayan dönem bedeli iade edilir.';
        suggestedQuestion = 'Erken çıkarsam kalan aylar yerine yalnızca o güne kadar aldığım indirimi ödeyebilir miyim?';
      }

      return { severity: 'high', plainTurkish, consequence, counterProposal, suggestedQuestion };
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
      let suggestedQuestion;
      if (involvesPrice) {
        counterProposal =
          'Ücret veya tarife değişiklikleri en az 30 gün önceden yazılı olarak bildirilir, resmi TÜFE üst sınırını aşamaz ve kullanıcı değişiklik öncesinde cezasız iptal hakkına sahiptir.';
        suggestedQuestion = 'Artış için resmi TÜFE tavanı ve en az 30 gün önceden yazılı bildirim ekleyebilir miyiz?';
      } else if (involvesOrderCancel) {
        counterProposal =
          'Onaylanan siparişler mücbir sebep dışında tek taraflı iptal edilemez; zorunlu iptal halinde ödenen tutar derhal iade edilir.';
        suggestedQuestion = 'Ödemesi onaylanan siparişin stok/fiyat gerekçesiyle iptal edilmeyeceğini teyit eder misiniz?';
      } else {
        counterProposal =
          'Gizlilik politikası ve kullanım koşullarındaki esaslı değişiklikler en az 30 gün önceden bildirilir; kullanıcı yeni şartları kabul etmezse cezasız cayma ve hesabını kapatma hakkına sahiptir.';
        suggestedQuestion = 'Koşullar değiştiğinde en az 30 gün önceden haber verilip onaylamadan vazgeçme hakkı tanınır mı?';
      }

      return { severity, plainTurkish, consequence, counterProposal, suggestedQuestion };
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
      const suggestedQuestion = days
        ? `İptal bildirimini noter/şube şartı olmadan ${days} gün önce e-posta ile yapabilir miyim?`
        : 'Açık onayım olmadan sözleşmenin otomatik yenilenmemesini maddeye ekleyebilir miyiz?';

      return { severity, plainTurkish, consequence, counterProposal, suggestedQuestion };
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
      let suggestedQuestion;
      if (hasLocation || hasContacts) {
        counterProposal =
          'Konum ve rehber gibi hassas veriler yalnızca kullanıcının açık rızasıyla ve temel hizmet için zorunlu teknik alt yüklenicilerle sınırlı işlenir; grup şirketlerine devredilmez.';
        suggestedQuestion = 'Konum ve rehber izni vermeden uygulamanın temel özelliklerini kullanabilir miyim?';
      } else if (hasRetention) {
        counterProposal =
          'Kullanıcı hesabını sildiğinde tüm kişisel veriler ve türetilmiş kayıtlar yasal saklama yükümlülükleri haricinde en geç 30 gün içinde kalıcı olarak silinir.';
        suggestedQuestion = 'Hesabımı sildiğimde tüm kayıtlarım en geç 30 gün içinde tamamen siliniyor mu?';
      } else {
        counterProposal =
          'Kişisel veriler açık rıza olmaksızın reklam, profilleme veya pazarlama amacıyla iş ortakları ve üçüncü taraflarla paylaşılmaz; yalnızca temel hizmetin ifası için işlenir.';
        suggestedQuestion = 'Reklam ve üçüncü taraf paylaşımını kapatıp hizmetten yararlanabilir miyim?';
      }

      return { severity, plainTurkish, consequence, counterProposal, suggestedQuestion };
    },
  },

  // 5. YETKİ / TAHKİM & SORUMLULUK REDDİ (Kırmızı / Sarı)
  {
    id: 'jurisdiction_liability',
    category: 'jurisdiction',
    ruleLabel: 'Yetki / Tahkim & Sorumluluk Kuralı',
    keywordExtractor:
      /(zorunlu\s+tahkim|dava\s+hakkından\s+feragat|sorumluluk\s+kabul\s+etmez|hiçbir\s+sorumluluk\s+üstlenmez|münhasır\s+yetkili\s+mahkeme|tek\s+yetkili\s+mahkeme)/i,
    pattern:
      /(zorunlu\s+tahkim|dava\s+hakkından\s+feragat|hiçbir\s+(?:şekilde\s+)?sorumluluk\s+(?:kabul\s+etmez|üstlenmez|taşımaz)|(?:münhasır|tek)\s+yetkili\s+mahkeme)/i,
    evaluate(sentence) {
      const s = sentence.toLocaleLowerCase('tr-TR');
      const isWaiver = /feragat|tahkim/.test(s);
      return {
        severity: isWaiver ? 'high' : 'medium',
        plainTurkish: isWaiver
          ? 'Uyuşmazlık durumunda yasal mahkeme veya hak arama yollarınız daraltılarak tek taraflı tahkim/yetki şartı getiriliyor.'
          : 'Karşı taraf hizmet kusuru veya gecikme halinde doğabilecek zararlardan sorumluluğunu baştan reddediyor.',
        consequence:
          'Bir sorun yaşadığınızda yaşadığınız şehirdeki Tüketici Hakem Heyeti veya mahkemelere başvurmak zorlaşabilir ve zarar tazmini talebiniz engellenebilir.',
        counterProposal:
          'Uyuşmazlıklarda tüketicinin yerleşim yerindeki Tüketici Hakem Heyeti ve Tüketici Mahkemeleri yetkilidir; karşı taraf kusurlu ifadan doğan zararlardan sorumludur.',
        suggestedQuestion:
          'Uyuşmazlık halinde kendi şehrimdeki Tüketici Hakem Heyeti yetkisini koruyabilir miyiz?',
      };
    },
  },
];

/**
 * ============================================================================
 * B2) ŞÜPHELİ İFADE DEDEKTİFİ ("MUALLAK DİL")
 * ============================================================================
 */
const VAGUE_PATTERNS = [
  {
    id: 'makul-sure',
    regex: /makul\s+(?:bir\s+)?süre(?:\s+içinde)?/gi,
    whyRisky: 'Net gün/saat sınırı olmadığı için teslimat veya iade süreci belirsiz biçimde uzayabilir.',
    suggestion: '"Makul süre" yerine net gün sayısı (ör. "en geç 7 iş günü içinde") yazdırın.',
  },
  {
    id: 'sirket-takdiri',
    regex: /(?:şirket(?:in)?|kurum(?:un)?|kiralayan(?:ın)?|işletme(?:nin)?|satıcı(?:nın)?)\s+takdir(?:inde|ine\s+bağlı)/gi,
    whyRisky: 'Karar tamamen karşı tarafın keyfi değerlendirmesine bırakılmıştır.',
    suggestion: 'Objektif ve ölçülebilir kriterlerin sözleşmede açıkça yazılmasını isteyin.',
  },
  {
    id: 'haber-vermeden',
    regex: /(?:önceden\s+haber\s+ver(?:il)?meksizin|önceden\s+haber\s+vermeden|bildirimde\s+bulunmaksızın|önceden\s+bildirilmeden)/gi,
    whyRisky: 'Önemli değişiklikler size bildirilmeden yürürlüğe girebilir.',
    suggestion: 'En az 30 gün önceden yazılı veya e-posta bildirimi şartı ekletin.',
  },
  {
    id: 'tek-tarafli',
    regex: /tek\s+taraflı(?:\s+olarak)?\s+(?:değiştirilebilir|değiştirme|belirleme|artırma|iptal)/gi,
    whyRisky: 'Sizin onayınız olmadan sözleşme dengesi aleyhinize bozulabilir.',
    suggestion: 'Değişiklikler için karşılıklı yazılı onay veya cezasız cayma hakkı isteyin.',
  },
  {
    id: 'piyasa-kosullari',
    regex: /piyasa\s+koşullarına\s+göre|enflasyon\s+beklentilerine\s+göre/gi,
    whyRisky: 'Resmi bir endeks (TÜFE) yerine yoruma açık zam gerekçesi oluşturur.',
    suggestion: 'TÜİK tarafından açıklanan resmi TÜFE tavan oranını net olarak bağlayın.',
  },
  {
    id: 'diledigi-zaman',
    regex: /dilediği\s+zaman(?:\s+(?:tek\s+taraflı|değiştir|güncelle|sonlandır))?/gi,
    whyRisky: 'Kullanıcı lehine değilse, karşı tarafa sınırsız keyfi hareket alanı tanır.',
    suggestion: 'Hangi somut koşullarda ve kaç gün ihbarla uygulanacağını netleştirin.',
  },
  {
    id: 'uygun-gordugu',
    regex: /uygun\s+gördüğü(?:\s+şekilde|\s+takdirde)?|gerekli\s+hallerde/gi,
    whyRisky: 'Hangi durumların "gerekli" veya "uygun" sayılacağı tanımlanmamıştır.',
    suggestion: 'İstisna hallerini somut örneklerle sınırlandırın.',
  },
  {
    id: 'suresiz',
    regex: /süresiz\s+olarak/gi,
    whyRisky: 'Zaman sınırı olmayan yetki veya veri saklama hakkı sonradan kontrolü kaybettirir.',
    suggestion: 'Açık bir bitiş veya silinme süresi (ör. en geç 30 gün / 2 yıl) ekletin.',
  },
];

export function detectVagueExpressions(rawText, sentences) {
  const results = [];
  if (!rawText || !sentences) return results;

  sentences.forEach((rawS, sIdx) => {
    if (isStandaloneHeading(rawS.text)) return;
    const sObj = stripLeadingClauseHeader(rawS);
    // "dilediği zaman sonlandırabilir" kullanıcı lehineyse şüpheli sayma
    const isUserFriendlyCancel = /dilediği\s+zaman\s+(?:sonlandırabilir|iptal\s+edebilir)/i.test(
      sObj.text
    );

    VAGUE_PATTERNS.forEach((vp) => {
      const re = new RegExp(vp.regex.source, 'gi');
      let m;
      while ((m = re.exec(sObj.text)) !== null) {
        if (vp.id === 'diledigi-zaman' && isUserFriendlyCancel) continue;
        results.push({
          id: `vague_${vp.id}_${sIdx}_${m.index}`,
          phrase: m[0].trim(),
          lineNumber: sObj.lineNumber,
          start: sObj.start + m.index,
          end: sObj.start + m.index + m[0].length,
          originalSentence: sObj.text,
          whyRisky: vp.whyRisky,
          suggestion: vp.suggestion,
        });
      }
    });
  });

  return results;
}

/**
 * ============================================================================
 * B3) GİZLİ TUZAK SKORU (0–100)
 * ============================================================================
 */
export function computeHiddenTrapScore(findings, vagueExpressions, ctx, profileWeights = null) {
  const w = profileWeights || {
    unilateral: 1,
    penalty: 1,
    renewal: 1,
    privacy: 1,
    jurisdiction: 1,
  };
  const byCat = {
    unilateral: findings.filter((f) => f.category === 'unilateral'),
    penalty: findings.filter((f) => f.category === 'penalty'),
    renewal: findings.filter((f) => f.category === 'renewal'),
    privacy: findings.filter((f) => f.category === 'privacy'),
    jurisdiction: findings.filter((f) => f.category === 'jurisdiction'),
  };

  const scoreCat = (arr, highPts, medPts, cap, mult = 1) => {
    const raw = arr.reduce((sum, f) => sum + (f.severity === 'high' ? highPts : medPts), 0);
    return Math.min(cap, Math.round(raw * mult));
  };

  const unilateralPts = scoreCat(byCat.unilateral, 22, 12, 24, w.unilateral ?? 1);
  const penaltyPts = scoreCat(byCat.penalty, 25, 14, 28, w.penalty ?? 1);
  const renewalPts = scoreCat(byCat.renewal, 16, 10, 18, w.renewal ?? 1);
  const privacyPts = scoreCat(byCat.privacy, 12, 7, 20, w.privacy ?? 1);
  const jurisdictionPts = scoreCat(byCat.jurisdiction, 12, 7, 12, w.jurisdiction ?? 1);

  // Gizli ücret / muallak dil katkısı (yalnızca gerçek risk varsa veya çok sayıda muallak dil varsa)
  const hiddenFeeBonus = ctx.noRefundDeposit && byCat.penalty.length > 0 ? 4 : 0;
  const vaguePts =
    findings.length === 0 && vagueExpressions.length === 0
      ? 0
      : Math.min(10, vagueExpressions.length * 3 + hiddenFeeBonus);

  const total = Math.min(
    100,
    unilateralPts + penaltyPts + renewalPts + privacyPts + jurisdictionPts + vaguePts
  );

  let level = 'safe';
  let label = 'Güvenli';
  if (total >= 40) {
    level = 'high';
    label = 'Yüksek Risk';
  } else if (total >= 1) {
    level = 'medium';
    label = 'Dikkat';
  }

  return {
    score: total,
    level,
    label,
    breakdown: [
      { id: 'penalty', label: 'Cezai Şart / Cayma', points: penaltyPts, max: 28 },
      { id: 'unilateral', label: 'Tek Taraflı Yetki', points: unilateralPts, max: 24 },
      { id: 'privacy', label: 'Veri Paylaşımı', points: privacyPts, max: 20 },
      { id: 'renewal', label: 'Otomatik Yenileme', points: renewalPts, max: 18 },
      { id: 'jurisdiction', label: 'Yetki / Tahkim', points: jurisdictionPts, max: 12 },
      { id: 'vague', label: 'Gizli Ücret & Muallak Dil', points: vaguePts, max: 10 },
    ],
  };
}

/**
 * ============================================================================
 * B4) KOPYALA-YAPIŞTIR "ÇEREZ & İZİN" MODU
 * ============================================================================
 */
export function buildCookiePrivacyBreakdown(rawText, findings, protectiveClauses) {
  const s = (rawText || '').toLocaleLowerCase('tr-TR');

  const collected = [];
  if (/(ad|soyad|kimlik|iletişim\s+bilgi|telefon|adres|e-posta)/i.test(s)) {
    collected.push('Kimlik ve iletişim bilgileri (ad, telefon, adres / e-posta)');
  }
  if (/konum\s+verisi|gps|lokasyon/i.test(s)) {
    collected.push('Cihaz konum verisi (arka plan / hareket bilgisi)');
  }
  if (/rehber\s+erişimi|kişi\s+listesi/i.test(s)) {
    collected.push('Telefon rehberi / kişi kayıtları');
  }
  if (/(kullanım\s+alışkanlık|profilleme|çerez|cookie|oturum|analitik|ip\s+adresi)/i.test(s)) {
    collected.push('Kullanım alışkanlıkları, çerezler ve davranışsal profil');
  }
  if (/ödeme|kart|fatura/i.test(s)) {
    collected.push('Ödeme ve fatura kayıtları');
  }

  const sharedWith = [];
  const hasPrivacyNegation = protectiveClauses.some(
    (p) => /paylaşılmaz|satılmaz|devredilmez/i.test(p.originalSentence)
  );
  if (hasPrivacyNegation && !findings.some((f) => f.category === 'privacy')) {
    sharedWith.push('Üçüncü taraflarla reklam veya satış amacıyla paylaşılmadığı beyan ediliyor.');
  } else {
    if (/iş\s+ortakları/i.test(s)) sharedWith.push('İş ortakları');
    if (/üçüncü\s+taraf/i.test(s)) sharedWith.push('Üçüncü taraf reklam / pazarlama firmaları');
    if (/grup\s+şirketleri/i.test(s)) sharedWith.push('Grup şirketleri ve bağlı kuruluşlar');
    if (/reklam|pazarlama|profilleme/i.test(s) && sharedWith.length === 0) {
      sharedWith.push('Reklam ve pazarlama ekosistemleri');
    }
  }

  const deletionSteps = [];
  if (/hesabını\s+silse\s+dahi[^.;\n]*anonimleştirilerek\s+saklan/i.test(s)) {
    deletionSteps.push(
      'Dikkat: Hesap silinse bile verilerin süresiz olarak anonimleştirilip saklanabileceği yazıyor.'
    );
  }
  if (/şifreli(?:\s+olarak)?\s+saklanır/i.test(s)) {
    deletionSteps.push('Şifrelerin şifreli olarak saklandığı belirtiliyor.');
  }
  if (/en\s+geç\s+\d+\s+gün\s+içinde\s+silin/i.test(s)) {
    deletionSteps.push('Metinde belirli gün içinde kalıcı silinme taahhüdü yer alıyor.');
  }
  if (deletionSteps.length === 0) {
    deletionSteps.push(
      'Hesap silme, çerez reddi veya KVKK m. 11 başvuru adımı metinde açıkça belirtilmemiş.'
    );
  }

  return {
    hasDataSignals: collected.length > 0 || sharedWith.length > 0,
    collected:
      collected.length > 0 ? collected : ['Metinde açıkça listelenen kişisel veri kategorisi bulunamadı.'],
    sharedWith:
      sharedWith.length > 0 ? sharedWith : ['Metinde üçüncü taraf paylaşımı açıkça belirtilmemiş.'],
    deletionSteps,
  };
}

/**
 * ============================================================================
 * B5) KABUL SİMÜLATÖRÜ ("YA EVET DERSEM?")
 * ============================================================================
 */
export function simulateAcceptance(result, selectedIds = null) {
  if (!result || result.isEmpty) return [];
  const activeFindings =
    Array.isArray(selectedIds) && selectedIds.length > 0
      ? result.findings.filter((f) => selectedIds.includes(f.id))
      : result.findings;

  const hasUnilateral = activeFindings.some((f) => f.category === 'unilateral');
  const hasPenalty = activeFindings.some((f) => f.category === 'penalty');
  const hasRenewal = activeFindings.some((f) => f.category === 'renewal');
  const hasPrivacy = activeFindings.some((f) => f.category === 'privacy');

  const month1Points = [];
  if (result.moneyAndDates?.monthlyCost) {
    month1Points.push(`Düzenli ödeme başlar: ${result.moneyAndDates.monthlyCost}.`);
  }
  if (hasPrivacy) {
    month1Points.push(
      'Uygulama/kurum onayladığınız anda konum, rehber veya kullanım verilerinizi toplayıp iş ortaklarıyla paylaşmaya başlayabilir.'
    );
  }
  if (month1Points.length === 0) {
    month1Points.push(
      'İlk ay mevcut sözleşme şartlarıyla standart kullanım başlar; seçili maddelerde ani ek yükümlülük görünmüyor.'
    );
  }

  const month6Points = [];
  if (hasUnilateral) {
    const uni = activeFindings.find((f) => f.category === 'unilateral');
    month6Points.push(uni.consequence);
  }
  if (hasPenalty) {
    const pen = activeFindings.find((f) => f.category === 'penalty');
    month6Points.push(`6. ayda çıkmak isterseniz: ${pen.consequence}`);
  }
  if (month6Points.length === 0) {
    month6Points.push(
      'Süreç ortasında tek taraflı fiyat artışı veya ağır cezai şart riski seçili maddelerde tespit edilmedi.'
    );
  }

  const exitPoints = [];
  if (hasRenewal) {
    const ren = activeFindings.find((f) => f.category === 'renewal');
    exitPoints.push(ren.consequence);
  }
  if (hasPrivacy && activeFindings.some((f) => /saklan|anonimleştir/i.test(f.originalSentence))) {
    exitPoints.push(
      'Hesabınızı kapatsanız dahi anonimleştirilmiş verileriniz süresiz olarak sistemde tutulmaya devam edebilir.'
    );
  }
  if (result.cancellationWindow?.lastCancelDateFormatted) {
    exitPoints.push(
      `Tahmini son iptal bildirimi tarihi: ${result.cancellationWindow.lastCancelDateFormatted}.`
    );
  }
  if (exitPoints.length === 0) {
    exitPoints.push(
      'Çıkış veya iptal anında ekstra otomatik yenileme tuzağı görünmüyor; yazılı iptal teyidi almanız yeterlidir.'
    );
  }

  return [
    {
      stage: '1. Ay',
      title: 'İmza & Başlangıç Anı',
      severity: hasPrivacy ? 'high' : 'neutral',
      points: month1Points,
    },
    {
      stage: '6. Ay',
      title: 'Süreç İçi Değişiklik & Erken Çıkış',
      severity: hasPenalty || hasUnilateral ? 'high' : 'neutral',
      points: month6Points,
    },
    {
      stage: 'Çıkış / İptal',
      title: 'Dönem Sonu & Yenileme Anı',
      severity: hasRenewal ? 'medium' : 'safe',
      points: exitPoints,
    },
  ];
}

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
    lineNumber: clauseObj.lineNumber,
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
  work: {
    id: 'work',
    label: 'İş / Staj Sözleşmesi',
    checklist: [
      'Mesai dışı kişisel projelerin fikri mülkiyet devri dışında kaldığını yazılı eklet.',
      'Rekabet yasağının süre ve kapsam sınırını (en fazla 6-12 ay) kontrol et.',
      'Eğitim/burs tazminatı varsa yalnızca belgeli ve kalan süre oranında olmasını iste.',
    ],
  },
  billing: {
    id: 'billing',
    label: 'Fatura & Kampanya Taahhüdü',
    checklist: [
      'İlk faturaya yansıyacak açılış/kurulum bedelini ve vergileri yazılı olarak sor.',
      'İndirimli ilk aylardan sonra aylık tutarın kaça çıkacağını takvime not et.',
      'Taahhüt bozulma bedelinin sadece aldığın indirim farkıyla sınırlı olduğunu doğrula.',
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
  if (/(rekabet\s+yasağı|fikri\s+mülkiyet|staj\s+sözleşmesi|iş\s+ve\s+uzun\s+dönem\s+staj|çalışanın)/.test(s)) {
    return CONTRACT_TYPE_CONFIGS.work;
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
  if (/(ev\s+interneti|kampanya\s+bozulma|kurulum\s+bedeli|tarife\s+listesi|elektrik\s+fatura)/.test(s)) {
    return CONTRACT_TYPE_CONFIGS.billing;
  }
  if (
    /(gizlilik\s+politikası|konum\s+verisi|rehber\s+erişimi|anonimleştirilerek|kişisel\s+verilerinizin|yapay\s+zek[aâ]\s+modeller)/.test(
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
    hasFinancialSignal,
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

  if (categoriesFound.has('jurisdiction') && questions.length < 3) {
    questions.push(
      'Uyuşmazlık halinde kendi yerleşim yerimdeki Tüketici Hakem Heyeti ve mahkemelerin yetkili olduğunu maddeye ekleyebilir miyiz?'
    );
  }

  return questions.slice(0, 3);
}

function buildPermissionMatrix(findings, contractType) {
  const hasPrivacyFindings = findings.some((f) => f.category === 'privacy');
  if (contractType.id !== 'privacy' && !hasPrivacyFindings) return null;

  const findMatchId = (regex) => {
    const hit = findings.find((f) => regex.test(f.originalSentence));
    return hit ? hit.id : null;
  };

  return [
    { id: 'location', label: 'Konum', findingId: findMatchId(/konum/i) },
    { id: 'contacts', label: 'Rehber', findingId: findMatchId(/rehber/i) },
    {
      id: 'ads',
      label: 'Reklam/Profilleme',
      findingId: findMatchId(/reklam|profilleme|pazarlama|üçüncü\s+taraf|iş\s+ortakları/i),
    },
    { id: 'retention', label: 'Saklama', findingId: findMatchId(/saklan|anonimleştir|hesabını\s+sil/i) },
  ];
}

/**
 * ============================================================================
 * ANA ANALİZ FONKSİYONU
 * ============================================================================
 */
export function analyzeContract(
  rawText,
  customRulePack = BUILTIN_RULE_PACK,
  domainProfileId = 'contract_rent'
) {
  const domainProfile = getDomainProfile(domainProfileId);
  const text = (rawText || '').trim();
  if (!text) {
    return {
      isEmpty: true,
      domainProfile,
      findings: [],
      protectiveClauses: [],
      vagueExpressions: [],
      forensics: {
        contradictions: [],
        obligationBalance: analyzeObligationBalance(''),
        hiddenFeeSignals: [],
      },
      highlights: [],
      permissionMatrix: null,
      cookiePrivacyBreakdown: null,
      cancellationWindow: null,
      trapScore: { score: 0, level: 'safe', label: 'Güvenli', breakdown: [] },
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
      financialContext: null,
      questions: [],
      sentenceCount: 0,
      rulePackVersion: customRulePack?.version || BUILTIN_RULE_PACK.version,
    };
  }

  const sentences = splitIntoSentences(rawText);
  const ctx = extractFinancialAndDateContext(rawText);
  const contractType = detectContractType(rawText);
  const findings = [];
  const protectiveClauses = [];
  const highlights = [];

  const customKeywords = Array.isArray(customRulePack?.customRiskKeywords)
    ? customRulePack.customRiskKeywords
    : [];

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
      const matchedCategoriesInClause = new Set();

      const pushFinding = (rule, evaluated, matchedTerms, findingId) => {
        const findingObj = {
          id: findingId,
          category: rule.category,
          categoryLabel: RISK_CATEGORIES[rule.category].label,
          severity: evaluated.severity,
          polarity: 'risky',
          lineNumber: clauseObj.lineNumber,
          originalSentence: cText,
          plainTurkish: evaluated.plainTurkish,
          consequence: evaluated.consequence,
          counterProposal: evaluated.counterProposal,
          suggestedQuestion: evaluated.suggestedQuestion,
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
        };
        findingObj.negotiationTiers = buildNegotiationTiers(findingObj);
        findings.push(findingObj);
        matchedCategoriesInClause.add(rule.category);

        if (evaluated.severity === 'high' || !highestSeverityForClause) {
          highestSeverityForClause = evaluated.severity;
          primaryFindingId = findingId;
        }
      };

      if (polarity === 'risky') {
        for (const rule of RISK_RULES) {
          if (!rule.pattern.test(cText)) continue;
          if (isNegatedForCategory(cText, rule.category)) continue;

          const evaluated = rule.evaluate(cText, ctx);
          const matchedTerms = extractMatchedKeywords(cText, rule.keywordExtractor);
          pushFinding(rule, evaluated, matchedTerms, `${rule.id}_${sIdx}_${cIdx}`);
        }

        for (const rule of DOMAIN_EXTRA_RULES) {
          if (matchedCategoriesInClause.has(rule.category)) continue;
          if (!rule.pattern.test(cText)) continue;
          if (isNegatedForCategory(cText, rule.category)) continue;

          const evaluated = rule.evaluate(cText, ctx);
          const matchedTerms = extractMatchedKeywords(cText, rule.keywordExtractor);
          pushFinding(rule, evaluated, matchedTerms, `${rule.id}_${sIdx}_${cIdx}`);
        }

        for (const rule of MULTILINGUAL_RISK_RULES) {
          if (matchedCategoriesInClause.has(rule.category)) continue;
          if (!rule.pattern.test(cText)) continue;
          if (isEnglishNegated(cText)) continue;

          const evaluated = rule.evaluate(cText, ctx);
          const matchedTerms = extractMatchedKeywords(cText, rule.keywordExtractor);
          pushFinding(rule, evaluated, matchedTerms, `${rule.id}_${sIdx}_${cIdx}`);
        }
      } else if (polarity === 'protective') {
        const protectiveItem = buildProtectiveClauseInfo(clauseObj);
        protectiveClauses.push(protectiveItem);
        highestSeverityForClause = 'safe';
        primaryFindingId = protectiveItem.id;
      }

      // Kullanıcı özel yerel kural paketi anahtar kelimeleri
      if (customKeywords.length > 0 && polarity !== 'protective') {
        const cLower = cText.toLocaleLowerCase('tr-TR');
        customKeywords.forEach((ck, kIdx) => {
          if (cLower.includes(ck.phrase.toLocaleLowerCase('tr-TR'))) {
            const findingId = `custom_${kIdx}_${sIdx}_${cIdx}`;
            const customFinding = {
              id: findingId,
              category: ck.category,
              categoryLabel: RISK_CATEGORIES[ck.category]?.label || 'Özel Kural',
              severity: ck.severity,
              polarity: 'risky',
              lineNumber: clauseObj.lineNumber,
              originalSentence: cText,
              plainTurkish: ck.explanation,
              consequence: 'Yerel özel kural paketinizdeki riskli ifade bu maddede tespit edildi.',
              counterProposal: 'Bu maddenin açık ve karşılıklı sınırlarla yeniden düzenlenmesini isteyin.',
              suggestedQuestion: `"${ck.phrase}" ifadesinin kapsamını netleştirebilir miyiz?`,
              triggerReason: {
                ruleLabel: 'Yerel Özel Kural Paketi',
                matchedTerms: [ck.phrase],
                summary: `Özel kural eşleşmesi: "${ck.phrase}"`,
              },
              start: clauseObj.start,
              end: clauseObj.end,
            };
            customFinding.negotiationTiers = buildNegotiationTiers(customFinding);
            findings.push(customFinding);
            if (!highestSeverityForClause || ck.severity === 'high') {
              highestSeverityForClause = ck.severity;
              primaryFindingId = findingId;
            }
          }
        });
      }

      if (highestSeverityForClause) {
        highlights.push({
          start: clauseObj.start,
          end: clauseObj.end,
          lineNumber: clauseObj.lineNumber,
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

  const vagueExpressions = detectVagueExpressions(rawText, sentences);
  const trapScore = computeHiddenTrapScore(findings, vagueExpressions, ctx, domainProfile.weights);
  const forensics = {
    contradictions: detectContradictions(rawText, sentences),
    obligationBalance: analyzeObligationBalance(rawText),
    hiddenFeeSignals: detectHiddenFeesAndLegalSignals(rawText),
  };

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
  const cookiePrivacyBreakdown = buildCookiePrivacyBreakdown(rawText, findings, protectiveClauses);

  const cancellationWindow =
    ctx.hasFinancialSignal || ctx.noticeDays || ctx.noticeHours || ctx.commitmentMonths
      ? calculateCancellationWindow({
          startDateStr: ctx.dates[0] || null,
          commitmentMonths: ctx.commitmentMonths,
          noticeDays: ctx.noticeDays,
          noticeHours: ctx.noticeHours,
          contractTypeId: contractType.id,
        })
      : null;

  const impactSummary = computeImpactSummaryStrip(findings, vagueExpressions, trapScore, ctx);

  return {
    isEmpty: false,
    domainProfile,
    findings,
    protectiveClauses,
    vagueExpressions,
    forensics,
    highlights,
    permissionMatrix,
    cookiePrivacyBreakdown,
    cancellationWindow,
    impactSummary,
    trapScore,
    redCount,
    yellowCount,
    overallRisk,
    contractType,
    missingProtections,
    moneyAndDates: ctx.card,
    financialContext: {
      monthlyAmount: ctx.monthlyAmount,
      annualAmount: ctx.annualAmount,
      commitmentMonths: ctx.commitmentMonths,
      noticeDays: ctx.noticeDays,
      noticeHours: ctx.noticeHours,
      firstDate: ctx.dates[0] || null,
    },
    questions,
    sentenceCount: sentences.length,
    rulePackVersion: customRulePack?.version || BUILTIN_RULE_PACK.version,
  };
}

/**
 * ============================================================================
 * F) İKİ METİN ARASI "SERTLEŞME FARKI" (DIFF MODU)
 * ============================================================================
 */
function classifyHardeningType(finding) {
  if (finding.category === 'penalty') return { key: 'ucretCezaArtiran', label: 'Ücret / Ceza Artıran' };
  if (finding.category === 'renewal') return { key: 'sureUzatan', label: 'Süre Uzatan' };
  if (
    finding.category === 'unilateral' &&
    /(?:^|[^\p{L}])(ücret\p{L}*|fiyat\p{L}*|kira\p{L}*|zam\p{L}*|tarife\p{L}*)/iu.test(
      finding.originalSentence
    )
  ) {
    return { key: 'ucretCezaArtiran', label: 'Ücret / Ceza Artıran' };
  }
  return { key: 'hakDaraltan', label: 'Hak Daraltan' };
}

export function compareContractVersions(oldText, newText) {
  const oldRes = analyzeContract(oldText);
  const newRes = analyzeContract(newText);

  const normalize = (str) =>
    str
      .toLocaleLowerCase('tr-TR')
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim();

  const oldSet = new Set(
    oldRes.findings.map((f) => `${f.category}::${normalize(f.originalSentence)}`)
  );
  const newSet = new Set(
    newRes.findings.map((f) => `${f.category}::${normalize(f.originalSentence)}`)
  );

  const newlyAddedRisks = newRes.findings
    .filter((f) => !oldSet.has(`${f.category}::${normalize(f.originalSentence)}`))
    .map((f) => ({
      ...f,
      hardening: classifyHardeningType(f),
    }));

  const removedRisks = oldRes.findings.filter(
    (f) => !newSet.has(`${f.category}::${normalize(f.originalSentence)}`)
  );

  // Tutar / süre / ihbar sertleşmeleri
  const numericShifts = [];
  const oldAmt = oldRes.financialContext?.monthlyAmount;
  const newAmt = newRes.financialContext?.monthlyAmount;
  if (oldAmt && newAmt && newAmt > oldAmt) {
    numericShifts.push({
      type: 'ucretCezaArtiran',
      label: 'Ücret / Ceza Artıran',
      detail: `Aylık tutar ${formatTRY(oldAmt)} → ${formatTRY(newAmt)} (+${formatTRY(
        newAmt - oldAmt
      )}) yükselmiş.`,
    });
  }

  const oldCommit = oldRes.financialContext?.commitmentMonths;
  const newCommit = newRes.financialContext?.commitmentMonths;
  if (oldCommit && newCommit && newCommit > oldCommit) {
    numericShifts.push({
      type: 'sureUzatan',
      label: 'Süre Uzatan',
      detail: `Taahhüt/süre ${oldCommit} ay → ${newCommit} aya uzatılmış.`,
    });
  }

  const oldNotice = oldRes.financialContext?.noticeDays;
  const newNotice = newRes.financialContext?.noticeDays;
  if (oldNotice && newNotice && newNotice > oldNotice) {
    numericShifts.push({
      type: 'sureUzatan',
      label: 'Süre Uzatan',
      detail: `İptal ihbar süresi ${oldNotice} gün → ${newNotice} güne çıkarılmış.`,
    });
  }

  const hardeningCounts = {
    hakDaraltan: newlyAddedRisks.filter((r) => r.hardening.key === 'hakDaraltan').length,
    sureUzatan:
      newlyAddedRisks.filter((r) => r.hardening.key === 'sureUzatan').length +
      numericShifts.filter((s) => s.type === 'sureUzatan').length,
    ucretCezaArtiran:
      newlyAddedRisks.filter((r) => r.hardening.key === 'ucretCezaArtiran').length +
      numericShifts.filter((s) => s.type === 'ucretCezaArtiran').length,
  };

  return {
    oldRed: oldRes.redCount,
    newRed: newRes.redCount,
    redDelta: newRes.redCount - oldRes.redCount,
    oldYellow: oldRes.yellowCount,
    newYellow: newRes.yellowCount,
    yellowDelta: newRes.yellowCount - oldRes.yellowCount,
    oldScore: oldRes.trapScore.score,
    newScore: newRes.trapScore.score,
    scoreDelta: newRes.trapScore.score - oldRes.trapScore.score,
    newlyAddedRisks,
    removedRisks,
    numericShifts,
    hardeningCounts,
  };
}

/**
 * ============================================================================
 * G) KARŞILAŞTIRMALI TEKLİF KARTI (TEKLİF A vs TEKLİF B)
 * ============================================================================
 */
export function compareTwoOffers(textA, textB, labelA = 'Teklif A', labelB = 'Teklif B') {
  const resA = analyzeContract(textA);
  const resB = analyzeContract(textB);

  let recommended = 'tie';
  if (resA.trapScore.score < resB.trapScore.score) recommended = 'A';
  else if (resB.trapScore.score < resA.trapScore.score) recommended = 'B';

  return {
    offerA: { label: labelA, result: resA },
    offerB: { label: labelB, result: resB },
    recommended,
    scoreDiff: Math.abs(resA.trapScore.score - resB.trapScore.score),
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
    'LEXDETECTORS — SÖZLEŞME ÖN KONTROL RAPORU',
    '========================================',
    `Sözleşme Türü       : ${result.contractType?.label || 'Genel Sözleşme'}`,
    `Gizli Tuzak Skoru   : ${result.trapScore?.score ?? 0} / 100 (${result.trapScore?.label || 'Güvenli'})`,
    `Genel Risk Seviyesi : ${riskLabelMap[result.overallRisk]}`,
    `Kırmızı Maddeler    : ${result.redCount}`,
    `Sarı Maddeler       : ${result.yellowCount}`,
    `Muallak İfadeler    : ${result.vagueExpressions?.length || 0}`,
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
      lines.push(`${i + 1}. ${badge} ${f.categoryLabel} (Satır #${f.lineNumber || 1})`);
      lines.push(`   Alıntı: "${f.originalSentence}"`);
      lines.push(`   Ne anlama geliyor?: ${f.plainTurkish}`);
      lines.push(`   Kabul edersem ne olur?: ${f.consequence}`);
      if (f.counterProposal) lines.push(`   Karşı Öneri: ${f.counterProposal}`);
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

  lines.push(
    'Not: Hukuki danışmanlık değildir; avukatın yerini almaz. LexDetectors (SözlükKalkanı Kural Motoru) ön kontrol aracıdır.'
  );
  return lines.join('\n');
}

/**
 * Markdown (.md) Raporu ("Markdown İndir")
 */
export function formatMarkdownReport(result) {
  if (!result || result.isEmpty) return '';

  const riskLabelMap = { high: '🔴 Yüksek Risk', medium: '🟡 Orta Risk', low: '🟢 Düşük Risk' };
  const lines = [
    '# LexDetectors — Sözleşme Ön Kontrol Raporu',
    '',
    `- **Sözleşme Türü:** ${result.contractType?.label || 'Genel Sözleşme'}`,
    `- **Gizli Tuzak Skoru:** ${result.trapScore?.score ?? 0}/100 (${result.trapScore?.label || 'Güvenli'})`,
    `- **Genel Risk Seviyesi:** ${riskLabelMap[result.overallRisk]}`,
    `- **Kırmızı Madde:** ${result.redCount}`,
    `- **Sarı Madde:** ${result.yellowCount}`,
    `- **Muallak İfade:** ${result.vagueExpressions?.length || 0}`,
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
      lines.push(`### ${i + 1}. ${f.categoryLabel} (${icon} · Satır #${f.lineNumber || 1})`);
      lines.push(`> "${f.originalSentence}"`, '');
      lines.push(`- **Ne anlama geliyor?:** ${f.plainTurkish}`);
      lines.push(`- **Bunu kabul edersem ne olur?:** ${f.consequence}`);
      if (f.counterProposal) lines.push(`- **Karşı Öneri:** ${f.counterProposal}`);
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
    '*Not: Hukuki danışmanlık değildir; avukatın yerini almaz. LexDetectors (SözlükKalkanı Kural Motoru) ile imza öncesi ön kontrol aracıdır.*'
  );
  return lines.join('\n');
}

/**
 * Canlı "Bunu Kabul Edersem Ne Olur?" 3'lü Etki Özet Şeridi
 * 1) 1. Yıl Toplam Çıkış
 * 2) En Kötü Senaryo (Ceza + Depozito)
 * 3) Gizli Maliyet / Tuzak Oranı
 */
export function computeImpactSummaryStrip(findings, vagueExpressions, trapScore, ctx) {
  // 1. Yıl Toplam Çıkış
  let year1Val = 'Doğrudan ücret yok';
  let year1Sub = ctx.hasFinancialSignal ? 'Tutar belirtilmemiş' : 'Veri / izin maliyeti';
  if (ctx.monthlyAmount) {
    const months = ctx.commitmentMonths ? Math.min(12, ctx.commitmentMonths) : 12;
    year1Val = formatTRY(ctx.monthlyAmount * months);
    year1Sub = `${formatTRY(ctx.monthlyAmount)} × ${months} ay`;
  } else if (ctx.annualAmount) {
    year1Val = formatTRY(ctx.annualAmount);
    year1Sub = 'Yıllık sabit bedel';
  }

  // 2. En Kötü Senaryo (Ceza + Depozito)
  let worstVal = 'Ek ceza yok';
  let worstSub = 'Belirgin mali ceza tespit edilmedi';
  const hasPrivacyRisk = findings.some((f) => f.category === 'privacy');
  const hasUnilateralRisk = findings.some((f) => f.category === 'unilateral');

  if (ctx.penaltyMonths && ctx.monthlyAmount) {
    const penTotal = formatTRY(ctx.penaltyMonths * ctx.monthlyAmount);
    worstVal = ctx.noRefundDeposit ? `${penTotal} + Depozito` : penTotal;
    worstSub = `${ctx.penaltyMonths} aylık cezai şart${ctx.noRefundDeposit ? ' + iade yok' : ''}`;
  } else if (ctx.halfRemainingPenalty && ctx.monthlyAmount && ctx.commitmentMonths) {
    const est = formatTRY((ctx.monthlyAmount * ctx.commitmentMonths) / 2);
    worstVal = `Maks. ${est}`;
    worstSub = 'Kalan ayların yarısı cayma bedeli';
  } else if (ctx.remainingMonthsPenalty && ctx.monthlyAmount && ctx.commitmentMonths) {
    const est = formatTRY(ctx.monthlyAmount * ctx.commitmentMonths);
    worstVal = `Maks. ${est}`;
    worstSub = 'Kalan tüm ayların tahsili';
  } else if (ctx.noRefundDeposit) {
    worstVal = 'Ödenen bedel yanar';
    worstSub = 'Depozito / peşinat iade edilmez';
  } else if (hasPrivacyRisk) {
    worstVal = 'Süresiz veri paylaşımı';
    worstSub = hasUnilateralRisk ? 'Tek taraflı şart değişikliği ile' : 'Üçüncü taraf aktarımı';
  } else if (hasUnilateralRisk) {
    worstVal = 'Sınırsız artış riski';
    worstSub = 'Üst tavan belirtilmemiş';
  }

  // 3. Gizli Maliyet / Tuzak Oranı
  const score = trapScore?.score ?? 0;
  const trapRatioVal = `%${score} · ${trapScore?.label || 'Güvenli'}`;
  const trapRatioSub = `${findings.length} riskli · ${vagueExpressions?.length || 0} muallak ifade`;

  return {
    year1Total: { label: '1. Yıl Toplam Çıkış', value: year1Val, sub: year1Sub },
    worstCase: { label: 'En Kötü Senaryo (Ceza + Depozito)', value: worstVal, sub: worstSub },
    trapRatio: { label: 'Gizli Maliyet / Tuzak Oranı', value: trapRatioVal, sub: trapRatioSub },
  };
}

const LEGAL_DISCLAIMER = 'Hukuki danışmanlık değildir; avukatın yerini almaz.';

/**
 * Karşı Tarafa Mesaj Paketi — 3 Hazır Ton:
 * 1) polite: Nazik Soru (WhatsApp / SMS)
 * 2) formal: Resmi Revize Talebi (E-posta)
 * 3) notice: İhtar / Noter Öncesi Özet
 */
export function formatMessagePack(result) {
  if (!result || result.isEmpty || result.findings.length === 0) return [];

  const categories = [...new Set(result.findings.map((f) => f.categoryLabel))];
  const docLabel = result.contractType?.label || 'Sözleşme';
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

  const politeText = [
    `Merhaba, ilettiğiniz ${docLabel.toLocaleLowerCase('tr-TR')} metnine hızlıca göz attım ${factLine}.`.trim(),
    'İmza atmadan önce şu birkaç noktayı netleştirebilir miyiz?',
    '',
    ...bulletLines,
    ...(kvkkLine ? ['', kvkkLine] : []),
    '',
    'Kısaca yazılı teyit edebilirseniz memnuniyetle devam edebiliriz, teşekkürler.',
    '',
    `Not: ${LEGAL_DISCLAIMER}`,
  ].join('\n');

  const formalText = [
    `Konu: ${docLabel} Taslağı Hakkında Revize Talebi (${categories.join(', ')})`,
    '',
    'Merhaba,',
    '',
    `Paylaştığınız ${docLabel.toLocaleLowerCase('tr-TR')} taslağını inceledim${
      factLine ? ` ${factLine}` : ''
    }. Sözleşmenin her iki taraf için de dengeli ve öngörülebilir olması adına aşağıdaki maddelerin revize edilmesini rica ederim:`,
    '',
    ...bulletLines,
    ...(kvkkLine ? ['', kvkkLine] : []),
    '',
    'Güncellenmiş metni iletmeniz halinde imza sürecini memnuniyetle tamamlayabiliriz.',
    '',
    'İyi çalışmalar dilerim,',
    '[Adınız Soyadınız]',
    '',
    '---',
    `Not: ${LEGAL_DISCLAIMER}`,
  ].join('\n');

  const clauseSummaryLines = result.findings.slice(0, 4).map(
    (f, idx) =>
      `${idx + 1}. [Satır #${f.lineNumber || 1} — ${f.categoryLabel}]: ${f.plainTurkish}${
        f.counterProposal ? ` (Talep edilen revize: ${f.counterProposal})` : ''
      }`
  );

  const noticeText = [
    `KONU: ${docLabel.toLocaleUpperCase('tr-TR')} — İMZA ÖNCESİ İTİRAZ VE YAZILI KAYIT ÖZETİ`,
    `Tarih: ${new Date().toLocaleDateString('tr-TR')}`,
    '',
    `Tarafıma sunulan ${docLabel.toLocaleLowerCase('tr-TR')} metninde aşağıdaki tek taraflı ve ağırlaştırıcı hükümler tespit edilmiştir${
      factLine ? ` ${factLine}` : ''
    }:`,
    '',
    ...clauseSummaryLines,
    ...(kvkkLine ? ['', kvkkLine] : []),
    '',
    'Yukarıda belirtilen maddeler yazılı olarak düzeltilmediği sürece ilgili hükümlere muvafakat etmediğimi bildirir, 7 iş günü içinde yazılı dönüş yapılmasını talep ederim.',
    '',
    'Ad Soyad / İmza: [Adınız Soyadınız]',
    '',
    '---',
    `Not: ${LEGAL_DISCLAIMER}`,
  ].join('\n');

  return [
    {
      id: 'polite',
      title: 'Nazik Soru',
      channel: 'WhatsApp / SMS',
      text: politeText,
    },
    {
      id: 'formal',
      title: 'Resmi Revize Talebi',
      channel: 'E-posta',
      text: formalText,
    },
    {
      id: 'notice',
      title: 'İhtar / Noter Öncesi Özet',
      channel: 'Resmi Kayıt',
      text: noticeText,
    },
  ];
}

/**
 * Tek Tıkla İtiraz / Revize Taslağı (geriye dönük uyumlu: 'email' | 'whatsapp' | 'notice')
 */
export function formatRevisionEmail(result, format = 'email') {
  const pack = formatMessagePack(result);
  if (pack.length === 0) return '';
  if (format === 'whatsapp' || format === 'polite') return pack[0].text;
  if (format === 'notice') return pack[2].text;
  return pack[1].text;
}
