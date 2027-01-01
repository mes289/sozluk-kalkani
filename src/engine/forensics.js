/**
 * SözlükKalkanı — Adli Metin Analizi, Çok Dilli Katman, Pazarlık Masası & Öncelik Matrisi
 * %100 İstemci Taraflı Deterministik Modül
 */

/**
 * ============================================================================
 * 1) ÇELİŞKİLİ BAĞLAÇ & SÜRE ÇELİŞKİSİ DENETÇİSİ
 * ============================================================================
 */
export function detectContradictions(rawText, sentences = []) {
  const contradictions = [];
  if (!rawText || !rawText.trim()) return contradictions;

  // A) Aynı belgede farklı ihbar / iptal gün süreleri (ör. "15 gün önce" vs "30 gün önce")
  const noticeDayHits = [];
  const noticeRe = /(\d+)\s*gün\s*(?:önce|içinde|ihbar|süreyle\s*bildirim)/gi;
  let m;
  while ((m = noticeRe.exec(rawText)) !== null) {
    const val = parseInt(m[1], 10);
    if (val > 0 && val <= 180) {
      const snippetStart = Math.max(0, m.index - 28);
      const snippetEnd = Math.min(rawText.length, m.index + m[0].length + 28);
      noticeDayHits.push({
        days: val,
        raw: m[0],
        snippet: rawText.slice(snippetStart, snippetEnd).replace(/\s+/g, ' ').trim(),
      });
    }
  }

  const distinctDays = [...new Set(noticeDayHits.map((h) => h.days))].sort((a, b) => a - b);
  if (distinctDays.length >= 2) {
    contradictions.push({
      id: `contra_days_${distinctDays.join('_')}`,
      type: 'duration_conflict',
      title: 'Farklı Süre / İhbar Çelişkisi',
      severity: 'high',
      detail: `Metnin farklı yerlerinde çelişen gün süreleri (${distinctDays
        .map((d) => `${d} gün`)
        .join(' ve ')}) geçiyor. Hangisinin geçerli olduğu net değil.`,
      evidence: noticeDayHits.slice(0, 2).map((h) => `"...${h.snippet}..."`),
    });
  }

  // B) Aynı cümlede veya noktalı virgülle bağlı yan hükümde çelişkili vaat + kısıt
  const opposingPairs = [
    {
      id: 'cancel_vs_norefund',
      title: 'İptal Hakkı ile İade Yasağı Çelişkisi',
      regex:
        /(?:iptal\s+ed(?:ilebilir|ebilir)|sonlandırabilir|vazgeçebilir|ücretsiz\s+iptal)[^.\n]{0,140}(?:^|[^\p{L}])(?:ancak|fakat|lakin|buna\s+karşılık|hariç)(?=$|[^\p{L}])[^.\n]{0,140}(?:iade\s+edilmez|geri\s+ödenmez|yanar|cayma\s+bedeli|cezai\s+şart|tahsil\s+edilir)/iu,
      detail:
        'Bir yandan iptal edebileceğiniz söylenirken, hemen devamında "ancak" ile başlayan kısımla iade hakkınız kaldırılıyor veya ceza ekleniyor.',
    },
    {
      id: 'fixed_vs_hike',
      title: 'Sabit Fiyat ile Tek Taraflı Artış Çelişkisi',
      regex:
        /(?:sabit\s+fiyat|ücret\s+değişmez|fiyat\s+garantisi)[^.\n]{0,150}(?:^|[^\p{L}])(?:ancak|fakat|lakin|buna\s+karşılık)(?=$|[^\p{L}])[^.\n]{0,150}(?:güncelle|artır|değiştir|tek\s+taraflı|saklı\s+tutar)/iu,
      detail:
        'Sabit fiyat vaadi verilmesine rağmen istisna bağlacıyla karşı tarafa tek taraflı fiyat güncelleme kapısı açık bırakılıyor.',
    },
    {
      id: 'free_vs_charge',
      title: 'Ücretsiz Vaat ile Otomatik Tahsilat Çelişkisi',
      regex:
        /(?:ücretsiz|bedelsiz)[^.\n]{0,140}(?:^|[^\p{L}])(?:ancak|fakat|aksi\s+takdirde|aksi\s+halde)(?=$|[^\p{L}])[^.\n]{0,140}(?:tahsil|ücretlendir|yıllık|otomatik|yansıtılır)/iu,
      detail:
        'Başta ücretsiz sunulan hizmet, süre sonunda veya küçük bir şart kaçırıldığında otomatik tahsilata dönüyor.',
    },
  ];

  const periodChunks = rawText.split(/[\n.!?]+/);
  periodChunks.forEach((chunk, idx) => {
    const clean = chunk.trim();
    if (clean.length < 18) return;
    opposingPairs.forEach((pair) => {
      if (pair.regex.test(clean)) {
        contradictions.push({
          id: `contra_${pair.id}_${idx}`,
          type: 'clause_conflict',
          title: pair.title,
          severity: 'high',
          detail: pair.detail,
          evidence: [clean],
        });
      }
    });
  });

  // C) Belge genelinde "sabit fiyat" varken başka maddede "ücret güncelleme hakkı" çelişkisi
  const hasFixedGuarantee = /sabit\s+fiyat|ücret\s+değiştirilemez/i.test(rawText);
  const hasUnilateralHike =
    /(?:ücret|fiyat|tarife)\s+güncelleme\s+hakkı|haber\s+vermeden[^.;\n]*(?:artır|güncelle|zam)/i.test(
      rawText
    );
  if (
    hasFixedGuarantee &&
    hasUnilateralHike &&
    !contradictions.some((c) => c.id.includes('fixed_vs_hike'))
  ) {
    contradictions.push({
      id: 'contra_doc_fixed_vs_hike',
      type: 'document_conflict',
      title: 'Belge İçi Fiyat Garantisi Çelişkisi',
      severity: 'high',
      detail:
        'Bir maddede fiyatın sabit olduğu belirtilirken başka bir maddede tek taraflı ücret güncelleme yetkisi tanınmış.',
      evidence: ['"sabit fiyat" vs "ücret güncelleme hakkı"'],
    });
  }

  return contradictions;
}

/**
 * ============================================================================
 * 2) TANIMSIZ TERİM SAYACI & TEK TARAFLI FİİL DENGESİ
 * ============================================================================
 */
const UNDEFINED_TERM_PATTERNS = [
  { label: 'ilgili yönetmelik / mevzuat', regex: /\bilgili\s+(?:yönetmelik|mevzuat|kanun\s+hükümleri)\b/gi },
  { label: 'standart / güncel tarife', regex: /\b(?:standart|güncel|cari)\s+(?:tarife|liste\s+fiyatı|ücret\s+listesi)\b/gi },
  { label: 'ek protokol / ek belgeler', regex: /\b(?:ek\s+protokol|ek\s+belgeler|ayrı\s+koşullar)\b/gi },
  { label: 'şirket / kurum politikası', regex: /\b(?:şirket|kurum|işletme)\s+(?:politikası|kuralları|prosedürleri|iç\s+yönetmeliği)\b/gi },
  { label: 'genel işlem koşulları', regex: /\bgenel\s+(?:işlem|hizmet|kullanım)\s+koşulları\b/gi },
  { label: 'piyasa koşulları', regex: /\bpiyasa\s+koşulları(?:na\s+göre)?\b/gi },
];

const USER_BURDEN_VERBS_REGEX =
  /\b(öder|ödemek\s+zorundadır|ödemesi\s+zorunludur|yükümlüdür|sorumludur|kabul\s+eder|kabul\s+edersiniz|taahhüt\s+eder|feragat\s+eder|karşılar|katlanır|tahsil\s+edilir)\b/gi;

const INSTITUTION_POWER_VERBS_REGEX =
  /\b(saklı\s+tutar|yetkilidir|belirler|belirleme|değiştirebilir|değiştirme\s+hakkı|güncelleme\s+hakkı|iptal\s+edebilir|feshedebilir|toplayabilir|paylaşılabilir|devredilebilir|uygulayabilir)\b/gi;

export function analyzeObligationBalance(rawText) {
  if (!rawText || !rawText.trim()) {
    return {
      undefinedTerms: [],
      undefinedTermCount: 0,
      userBurdenCount: 0,
      institutionPowerCount: 0,
      userBurdenRatio: 50,
      balanceLevel: 'balanced',
      balanceLabel: 'Dengeli Dil',
    };
  }

  const undefinedTerms = [];
  UNDEFINED_TERM_PATTERNS.forEach((item) => {
    const matches = [...rawText.matchAll(item.regex)];
    if (matches.length > 0) {
      undefinedTerms.push({
        label: item.label,
        phrase: matches[0][0],
        count: matches.length,
      });
    }
  });

  const userBurdenMatches = [...rawText.matchAll(USER_BURDEN_VERBS_REGEX)];
  const institutionPowerMatches = [...rawText.matchAll(INSTITUTION_POWER_VERBS_REGEX)];

  const userBurdenCount = userBurdenMatches.length;
  const institutionPowerCount = institutionPowerMatches.length;
  const totalPowerPressure = userBurdenCount + institutionPowerCount;

  // Negatif koruyucu sözleşmelerde tek taraflı baskı düşüktür
  const protectiveCounterMatches = [
    ...rawText.matchAll(/\b(sonlandırabilir|iade\s+edilir|uygulanmaz|alınmaz|paylaşılmaz|saklıdır)\b/gi),
  ].length;

  let balanceLevel = 'balanced';
  let balanceLabel = 'Dengeli Dil';
  if (totalPowerPressure >= 4 && totalPowerPressure > protectiveCounterMatches * 2) {
    balanceLevel = 'heavy';
    balanceLabel = 'Tek Taraflı Ağır Yük';
  } else if (totalPowerPressure >= 2 && totalPowerPressure > protectiveCounterMatches) {
    balanceLevel = 'tilted';
    balanceLabel = 'Karşı Taraf Lehine';
  }

  const userBurdenRatio =
    totalPowerPressure + protectiveCounterMatches === 0
      ? 50
      : Math.round((totalPowerPressure / (totalPowerPressure + protectiveCounterMatches)) * 100);

  return {
    undefinedTerms,
    undefinedTermCount: undefinedTerms.reduce((acc, t) => acc + t.count, 0),
    userBurdenCount,
    institutionPowerCount,
    protectiveVerbCount: protectiveCounterMatches,
    userBurdenRatio,
    balanceLevel,
    balanceLabel,
  };
}

/**
 * ============================================================================
 * 3) GİZLİ ÜCRET, KÜÇÜK YAZI & YETKİ SİNYALLERİ
 * ============================================================================
 */
const HIDDEN_SIGNAL_SPECS = [
  {
    id: 'sig_setup_fee',
    label: 'Açılış / Kurulum Ücreti',
    group: 'Gizli Ücret',
    regex: /(?:açılış|kurulum|aktivasyon|kayıt)\s+(?:ücreti|bedeli)|dosya\s+masrafı/i,
    negation: /(?:açılış|kurulum|aktivasyon|kayıt)\s+(?:ücreti|bedeli)[^.;\n]*(?:alınmaz|yoktur|ücretsiz)/i,
  },
  {
    id: 'sig_card_fee',
    label: 'Kart Aidatı / Komisyon',
    group: 'Gizli Ücret',
    regex: /kart\s+aidatı|yıllık\s+aidat|işlem\s+ücreti|komisyon\s+oran/i,
    negation: /(?:kart\s+aidatı|aidat|komisyon)[^.;\n]*(?:alınmaz|yoktur|ücretsiz)/i,
  },
  {
    id: 'sig_discount_clawback',
    label: 'İndirim Geri Ödemesi',
    group: 'Gizli Ücret',
    regex: /kampanya\s+bozulma|indirim(?:lerin)?\s+(?:tamamı|geri\s+(?:öden|tahsil))|tarife\s+farkı/i,
    negation: /indirim[^.;\n]*(?:geri\s+alınmaz|talep\s+edilmez)/i,
  },
  {
    id: 'sig_notary',
    label: 'Noter / Şube Şartı',
    group: 'Küçük Yazı',
    regex: /noter\s+(?:aracılığıyla|ihtarnamesi|kanalıyla)|şubeye\s+bizzat|iadeli\s+taahhütlü/i,
    negation: /noter[^.;\n]*(?:gerekmez|şartı\s+yoktur)/i,
  },
  {
    id: 'sig_arbitration',
    label: 'Tahkim / Hak Feragati',
    group: 'Yetki & Hukuk',
    regex: /zorunlu\s+tahkim|tahkim\s+merkezi|dava\s+hakkından\s+feragat|\barbitration\b/i,
    negation: /tahkim[^.;\n]*zorunlu\s+değildir/i,
  },
  {
    id: 'sig_court',
    label: 'Yetkili Mahkeme Kısıtı',
    group: 'Yetki & Hukuk',
    regex: /(?:münhasır|tek)\s+yetkili\s+mahkeme|(?:istanbul|ankara|izmir)\s+mahkemeleri\s+yetkili/i,
    negation: /tüketici\s+hakem\s+heyeti[^.;\n]*saklıdır/i,
  },
  {
    id: 'sig_prechecked',
    label: 'Önceden Seçili Paket / Sigorta',
    group: 'Dijital Tuzak',
    regex: /önceden\s+seçili|varsayılan\s+olarak\s+(?:aktif|seçili|işaretli)|zorunlu[^.;\n]*ek\s+(?:koruma\s+)?sigortası/i,
    negation: /isteğe\s+bağlıdır|zorunlu\s+değildir/i,
  },
  {
    id: 'sig_trial_charge',
    label: 'Deneme → Otomatik Tahsilat',
    group: 'Dijital Tuzak',
    regex: /ücretsiz\s+deneme[^.;\n]*(?:otomatik|yıllık|tahsil)|free\s+trial[^.;\n]*(?:auto|charge|annual)/i,
    negation: /otomatik\s+(?:olarak\s+)?ücretlendirilmez|will\s+not\s+automatically\s+charge/i,
  },
];

export function detectHiddenFeesAndLegalSignals(rawText) {
  if (!rawText || !rawText.trim()) return [];
  const signals = [];
  for (const spec of HIDDEN_SIGNAL_SPECS) {
    if (spec.regex.test(rawText) && !(spec.negation && spec.negation.test(rawText))) {
      const m = rawText.match(spec.regex);
      signals.push({
        id: spec.id,
        label: spec.label,
        group: spec.group,
        matchedPhrase: m ? m[0].trim() : spec.label,
      });
    }
  }
  return signals;
}

/**
 * ============================================================================
 * 4) ÇOK DİLLİ (İNGİLİZCE TOS / ŞARTNAME) ANAHTAR KELİME KATMANI
 * ============================================================================
 */
export const ENGLISH_NEGATION_REGEX =
  /\b(will\s+not\s+(?:automatically\s+)?renew|does\s+not\s+(?:automatically\s+)?renew|no\s+auto[-\s]?renewal|no\s+early\s+termination\s+fee|no\s+cancellation\s+fee|no\s+liquidated\s+damages|do\s+not\s+sell|will\s+not\s+sell|does\s+not\s+share|never\s+share|fully\s+refundable|no\s+hidden\s+fees|cancel\s+at\s+any\s+time\s+without\s+penalty)\b/i;

export function isEnglishNegated(clauseText) {
  return ENGLISH_NEGATION_REGEX.test(clauseText || '');
}

export const MULTILINGUAL_RISK_RULES = [
  {
    id: 'en_auto_renewal',
    category: 'renewal',
    ruleLabel: 'İngilizce Otomatik Yenileme Kuralı (Auto-Renewal)',
    keywordExtractor: /(auto[-\s]?renewal|automatically\s+renew(?:s|ed|al)?|billed\s+automatically)/i,
    pattern: /(auto[-\s]?renewal|automatically\s+renew(?:s|ed|al)?|billed\s+automatically)/i,
    evaluate() {
      return {
        severity: 'high',
        plainTurkish:
          'İngilizce maddede belirtildiği üzere, siz önceden iptal etmezseniz aboneliğiniz otomatik olarak yenilenir ve kartınızdan ücret çekilir.',
        consequence:
          'Yenileme tarihini kaçırmanız halinde ek onayınız sorulmadan yeni dönem bedeli hesabınızdan otomatik tahsil edilir.',
        counterProposal:
          'Abonelik dönem sonunda açık onay olmadan otomatik yenilenmemeli, yenileme öncesi en az 15 gün önce e-posta ile hatırlatma yapılmalıdır.',
        suggestedQuestion:
          'Otomatik yenilemeyi (auto-renewal) baştan kapatıp sadece onayım ile uzatma yapabilir miyim?',
      };
    },
  },
  {
    id: 'en_arbitration_indemnification',
    category: 'jurisdiction',
    ruleLabel: 'İngilizce Tahkim & Tazminat Kuralı (Arbitration / Indemnification)',
    keywordExtractor:
      /(binding\s+arbitration|mandatory\s+arbitration|\barbitration\b|\bindemnification\b|\bindemnify\b|class\s+action\s+waiver)/i,
    pattern:
      /(binding\s+arbitration|mandatory\s+arbitration|\barbitration\b|\bindemnification\b|agree\s+to\s+indemnify|class\s+action\s+waiver)/i,
    evaluate(sentence) {
      const hasIndemnify = /indemnif/i.test(sentence);
      return {
        severity: 'high',
        plainTurkish: hasIndemnify
          ? 'İngilizce "indemnification" hükmü gereği, karşı tarafın uğrayabileceği hukuki zarar ve masrafları tazmin etme sorumluluğu size yükleniyor.'
          : 'İngilizce "arbitration" / feragat maddesiyle uyuşmazlıklarda normal mahkeme yerine zorunlu tahkime gitmeniz şart koşuluyor.',
        consequence: hasIndemnify
          ? 'Olası bir üçüncü taraf talebinde şirket yerine sizin yüksek hukuki masraf ve tazminat ödeme riskiniz doğar.'
          : 'Bir anlaşmazlıkta yerel tüketici hakem heyetine veya mahkemeye başvurmak zorlaşır ve masraflı tahkim süreci gerekir.',
        counterProposal:
          'Zorunlu tahkim ve tek taraflı tazminat (indemnification) hükmü kaldırılmalı; tüketicinin yerel mahkeme hakları saklı kalmalıdır.',
        suggestedQuestion:
          'Zorunlu tahkim ve tek taraflı tazminat sorumluluğu yerine standart yerel yasal yetkiyi uygulayabilir miyiz?',
      };
    },
  },
  {
    id: 'en_liquidated_damages',
    category: 'penalty',
    ruleLabel: 'İngilizce Cezai Şart Kuralı (Liquidated Damages / Non-Refundable)',
    keywordExtractor: /(liquidated\s+damages|early\s+termination\s+fee|non[-\s]?refundable)/i,
    pattern: /(liquidated\s+damages|early\s+termination\s+fee|\bnon[-\s]?refundable\b)/i,
    evaluate(sentence) {
      const isNonRefund = /non[-\s]?refundable/i.test(sentence);
      return {
        severity: 'high',
        plainTurkish: isNonRefund
          ? 'İngilizce "non-refundable" şartı nedeniyle ödediğiniz bedeller iptal veya vazgeçme halinde kesinlikle geri ödenmez.'
          : 'İngilizce "liquidated damages / early termination fee" maddesi erken çıkışta önceden belirlenmiş ağır bir ceza ödemenizi zorunlu kılar.',
        consequence:
          'Hizmetten memnun kalmasanız veya erken ayrılsanız bile ödediğiniz parayı geri alamama veya ek erken çıkış cezası ödeme riski doğar.',
        counterProposal:
          'Erken çıkış cezası makul bir üst sınırla sınırlandırılmalı ve kullanılmayan dönem bedeli iade edilmelidir.',
        suggestedQuestion:
          'Erken çıkış cezası (early termination fee) ve iade yasağı (non-refundable) için makul bir iptal hakkı tanıyor musunuz?',
      };
    },
  },
  {
    id: 'en_sole_discretion',
    category: 'unilateral',
    ruleLabel: 'İngilizce Tek Taraflı Yetki Kuralı (Sole Discretion)',
    keywordExtractor: /(sole\s+discretion|without\s+prior\s+notice|modify\s+terms\s+at\s+any\s+time)/i,
    pattern:
      /(in\s+(?:our|its)\s+sole\s+discretion|without\s+prior\s+notice|modify\s+(?:these\s+)?terms\s+at\s+any\s+time)/i,
    evaluate() {
      return {
        severity: 'high',
        plainTurkish:
          'İngilizce "sole discretion / without prior notice" ifadesiyle şirket size önceden haber vermeden şartları kendi takdiriyle tek taraflı değiştirebilir.',
        consequence:
          'Onayladığınız kullanım koşulları veya fiyat politikası siz fark etmeden aleyhinize değiştirilebilir.',
        counterProposal:
          'Esaslı değişiklikler en az 30 gün önceden bildirilmeli ve kabul etmeyen kullanıcıya cezasız iptal hakkı verilmelidir.',
        suggestedQuestion:
          'Koşullarda değişiklik yapılmadan önce en az 30 gün önceden bildirim ve ücretsiz çıkış hakkı sağlanıyor mu?',
      };
    },
  },
  {
    id: 'en_data_sharing',
    category: 'privacy',
    ruleLabel: 'İngilizce Veri Paylaşımı Kuralı (Third-Party Data)',
    keywordExtractor: /(share\s+your\s+(?:personal\s+)?data|third[-\s]?party\s+advertis|train\s+(?:our\s+)?ai)/i,
    pattern:
      /((?:sell|share)\s+your\s+(?:personal\s+)?data\s+with\s+third\s+part|third[-\s]?party\s+advertis|train\s+(?:our\s+)?ai\s+models)/i,
    evaluate() {
      return {
        severity: 'high',
        plainTurkish:
          'İngilizce gizlilik maddesine göre kişisel verileriniz üçüncü taraf reklam ortaklarıyla paylaşılabilir veya yapay zekâ eğitiminde kullanılabilir.',
        consequence:
          'Verileriniz hedefli reklam ağlarına aktarılabilir ve kontrolünüz dışındaki sistemlerde işlenebilir.',
        counterProposal:
          'Üçüncü taraf reklam paylaşımı ve yapay zekâ eğitim kullanımı varsayılan olarak kapalı tutulmalı, kullanıcı onayı aranmalıdır.',
        suggestedQuestion:
          'Üçüncü taraf veri paylaşımını ve AI eğitim kullanımını kapatarak hizmeti kullanabilir miyim?',
      };
    },
  },
];

/**
 * ============================================================================
 * 5) 3 KADEMELİ PAZARLIK MASASI (İDEAL REVİZE · ORTA YOL · KIRMIZI ÇİZGİ)
 * ============================================================================
 */
export function buildNegotiationTiers(finding) {
  if (!finding) return [];
  const cat = finding.category;
  const idealText =
    finding.counterProposal ||
    'Bu madde karşılıklı yazılı onay ve açık üst sınır içerecek şekilde yeniden düzenlenmelidir.';

  if (cat === 'penalty') {
    return [
      {
        tier: 'ideal',
        label: 'İdeal Revize',
        difficulty: 'Direnç Gösterilebilir',
        tone: 'green',
        text: idealText,
      },
      {
        tier: 'middle',
        label: 'Orta Yol',
        difficulty: 'Kolay Kabul Edilir',
        tone: 'amber',
        text: 'Erken çıkış halinde ceza en fazla 1 aylık bedel (veya o güne kadar sağlanan fiili indirim tutarı) ile sınırlandırılır; hasar yoksa depozito 14 gün içinde iade edilir.',
      },
      {
        tier: 'redline',
        label: 'Kırmızı Çizgi',
        difficulty: 'Vazgeçilmez Sınır',
        tone: 'red',
        text: 'Üst sınırı belirsiz cezai şartı, kalan tüm ayların peşin tahsilini ve depozitonun gerekçesiz yanmasını kabul etmiyorum; bu madde düzeltilmeden imzalamam.',
      },
    ];
  }

  if (cat === 'unilateral') {
    return [
      {
        tier: 'ideal',
        label: 'İdeal Revize',
        difficulty: 'Direnç Gösterilebilir',
        tone: 'green',
        text: idealText,
      },
      {
        tier: 'middle',
        label: 'Orta Yol',
        difficulty: 'Kolay Kabul Edilir',
        tone: 'amber',
        text: 'Değişiklikler en az 30 gün önceden e-posta ile bildirilir; kullanıcı yeni şartı kabul etmezse cezasız fesih hakkını kullanabilir.',
      },
      {
        tier: 'redline',
        label: 'Kırmızı Çizgi',
        difficulty: 'Vazgeçilmez Sınır',
        tone: 'red',
        text: 'Önceden haber vermeden ve tavan oran (TÜFE) olmadan tek taraflı fiyat veya şart değişikliği yetkisini kabul etmiyorum.',
      },
    ];
  }

  if (cat === 'renewal') {
    return [
      {
        tier: 'ideal',
        label: 'İdeal Revize',
        difficulty: 'Kolay Kabul Edilir',
        tone: 'green',
        text: idealText,
      },
      {
        tier: 'middle',
        label: 'Orta Yol',
        difficulty: 'Kolay Kabul Edilir',
        tone: 'amber',
        text: 'Süre bitiminden 15 gün önce hatırlatma gönderilir; noter veya şube şartı olmadan e-posta / uygulama içi tek tıkla iptal geçerli sayılır.',
      },
      {
        tier: 'redline',
        label: 'Kırmızı Çizgi',
        difficulty: 'Vazgeçilmez Sınır',
        tone: 'red',
        text: 'Onayım olmadan 1 yıl daha otomatik bağlanmayı veya noter şartlı iptal engelini kabul etmiyorum.',
      },
    ];
  }

  if (cat === 'privacy') {
    return [
      {
        tier: 'ideal',
        label: 'İdeal Revize',
        difficulty: 'Direnç Gösterilebilir',
        tone: 'green',
        text: idealText,
      },
      {
        tier: 'middle',
        label: 'Orta Yol',
        difficulty: 'Kolay Kabul Edilir',
        tone: 'amber',
        text: 'Pazarlama, profilleme, yapay zekâ eğitimi ve konum/rehber izinleri isteğe bağlı (opt-in) tutulur; temel hizmet bu izinler olmadan da çalışır.',
      },
      {
        tier: 'redline',
        label: 'Kırmızı Çizgi',
        difficulty: 'Vazgeçilmez Sınır',
        tone: 'red',
        text: 'Kişisel verilerimin üçüncü taraflara satılmasını veya hesap silindikten sonra süresiz saklanmasını kabul etmiyorum.',
      },
    ];
  }

  // jurisdiction & diğerleri
  return [
    {
      tier: 'ideal',
      label: 'İdeal Revize',
      difficulty: 'Direnç Gösterilebilir',
      tone: 'green',
      text: idealText,
    },
    {
      tier: 'middle',
      label: 'Orta Yol',
      difficulty: 'Kolay Kabul Edilir',
      tone: 'amber',
      text: 'Kısıtlayıcı kapsam (süre, bölge veya yetkili merci) makul yasal sınırlarla daraltılır ve tüketici/çalışan temel hakları korunur.',
    },
    {
      tier: 'redline',
      label: 'Kırmızı Çizgi',
      difficulty: 'Vazgeçilmez Sınır',
      tone: 'red',
      text: 'Yasal hak arama yollarımdan tamamen feragat etmeyi veya sınırsız sorumluluk yüklenmeyi kabul etmiyorum.',
    },
  ];
}

/**
 * ============================================================================
 * 6) MADDE ÖNCELİKLENDİRME MATRİSİ ("ÖNCE ŞU MADDELERİ DEĞİŞTİR")
 * ============================================================================
 */
export function buildPriorityMatrix(findings = [], decisionMap = {}) {
  if (!findings || findings.length === 0) return [];

  const scored = findings.map((f) => {
    const decision = decisionMap[f.id] || null;
    let weight = 0;
    let actionLabel = 'İncele ve netleştir';
    let priorityLevel = 'medium';

    if (decision === 'reject') {
      weight += 100;
      actionLabel = 'İmzadan önce mutlaka çıkarılmalı';
      priorityLevel = 'urgent';
    } else if (decision === 'negotiate') {
      weight += 70;
      actionLabel = 'Pazarlık masasına ilk bunu koy';
      priorityLevel = 'high';
    } else if (decision === 'accept') {
      weight += 5;
      actionLabel = 'Kabul edildi — son kontrol yeterli';
      priorityLevel = 'low';
    } else {
      weight += 40;
      actionLabel = 'Karar verilmedi — revize önerisini incele';
      priorityLevel = f.severity === 'high' ? 'high' : 'medium';
    }

    if (f.isRedLine) {
      weight += 45;
      if (decision !== 'accept') {
        priorityLevel = 'urgent';
        actionLabel = 'Kırmızı çizginizle çakışıyor — ilk bunu değiştirin';
      }
    }
    if (f.severity === 'high') weight += 20;
    else weight += 10;

    return {
      findingId: f.id,
      lineNumber: f.lineNumber || 1,
      categoryLabel: f.categoryLabel,
      plainTurkish: f.plainTurkish,
      decision,
      isRedLine: Boolean(f.isRedLine),
      severity: f.severity,
      weight,
      priorityLevel,
      actionLabel,
    };
  });

  return scored
    .sort((a, b) => b.weight - a.weight || a.lineNumber - b.lineNumber)
    .map((item, idx) => ({ ...item, rank: idx + 1 }));
}
