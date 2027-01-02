/**
 * LexDetectors Eklenti — Tam Özellikli Analiz Motoru & Kırmızı Çizgi Kuralları (v1.0)
 * Chrome MV3 content_scripts uyumlu (globalThis.LexDetectorsRedLines).
 * - Türkçe & İngilizce olumsuzluk koruması (sıfır yanlış alarm)
 * - Çelişki & gizli ücret sinyalleri tespiti
 * - 3 kademeli Pazarlık Masası (İdeal Revize / Orta Yol / Kırmızı Çizgi)
 * - 3 üsluplu Mesaj Paketi + Sansürlü Paylaşım (TCKN/IBAN/Telefon/E-posta maskeleme)
 * - 4 Aile/Profil Kırmızı Çizgi Seti (Öğrenci, Kiracı, Freelancer, Abonelik Avcısı)
 */
(function (global) {
  const REDLINES_STORAGE_KEY = 'sozluk_kalkani_redlines_v2';

  const DEFAULT_REDLINE_RULES = [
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

  const FAMILY_REDLINE_PRESETS = [
    {
      id: 'student',
      name: 'Öğrenci',
      enabledBuiltins: ['rl_penalty_3m', 'rl_no_auto_renewal'],
      customKeywords: [
        { keyword: 'devamsızlık', label: 'Devamsızlıkta ücret yanması yasak' },
        { keyword: 'eğitim tazminatı', label: 'Eğitim / burs tazminatı yasak' },
      ],
    },
    {
      id: 'tenant',
      name: 'Kiracı',
      enabledBuiltins: ['rl_penalty_3m', 'rl_no_unilateral'],
      customKeywords: [
        { keyword: 'depozito', label: 'Depozito iade yasağı istemiyorum' },
        { keyword: 'noter', label: 'Noter şartlı ihbar istemiyorum' },
      ],
    },
    {
      id: 'freelancer',
      name: 'Freelancer',
      enabledBuiltins: ['rl_no_unilateral'],
      customKeywords: [
        { keyword: 'rekabet yasağı', label: 'Rekabet yasağı istemiyorum' },
        { keyword: 'mesai dışı', label: 'Mesai dışı kişisel işler devredilemez' },
      ],
    },
    {
      id: 'sub_hunter',
      name: 'Abonelik',
      enabledBuiltins: ['rl_no_auto_renewal', 'rl_no_third_party'],
      customKeywords: [
        { keyword: 'ücretsiz deneme', label: 'Deneme sonrası otomatik çekim yasak' },
        { keyword: 'kampanya bozulma', label: 'Kampanya bozulma cezası yasak' },
      ],
    },
  ];

  const NEGATION_RE =
    /(?:^|[^\p{L}])(uygulanmaz|alınmaz|tahsil\s+edilmez|istenmez|ödenmez|paylaşılmaz|satılmaz|devredilmez|aktarılmaz|uzamaz|yenilenmez|değiştirilemez|güncellenemez|artırılamaz|yapılmaz|yoktur|bulunmamaktadır|kesilmez|talep\s+edilmez|yansıtılmaz|will\s+not\s+(?:automatically\s+)?renew|no\s+early\s+termination\s+fee|do\s+not\s+sell|does\s+not\s+share|fully\s+refundable)(?=$|[^\p{L}])/iu;

  const HARMFUL_NEGATION_RE =
    /iade\s+edilmez|iade\s+yapılmaz|geri\s+ödenmez|peşinat\s+yanar|cayma\s+hakkı\s+kabul\s+edilmez|\bnon[-\s]?refundable\b/i;

  const RISK_RULES = [
    {
      id: 'penalty',
      category: 'penalty',
      label: 'Ceza / Cayma',
      severity: 'high',
      regex:
        /(cezai\s+şart|cayma\s+bedeli|erken\s+(?:çıkış|iptal|fesih|bırakma|kapama\s+masrafı)|kalan\s+(?:ayların|taksitlerin)|iade\s+edilmez|peşinat\s+yanar|gecikme\s+faizi|kampanya\s+bozulma|eğitim\s+tazminatı|liquidated\s+damages|early\s+termination\s+fee|\bnon[-\s]?refundable\b)/i,
      explain(sentence) {
        const s = sentence.toLocaleLowerCase('tr-TR');
        if (/kalan\s+(?:ayların|taksitlerin)\s+yarısı/.test(s)) {
          return {
            plain: 'Süre bitmeden çıkarsanız kullanmayacağınız kalan ayların yarısı kadar cayma bedeli istenir.',
            impact: 'Erken iptalde faturanıza toplu cayma bedeli yansıtılır.',
            proposal: 'Erken iptalde yalnızca o güne kadar sağlanan fiili indirim tutarı talep edilir; ek ceza uygulanmaz.',
          };
        }
        if (/kalan\s+(?:ayların|taksitlerin)/.test(s)) {
          return {
            plain: 'Erken ayrılırsanız kullanmayacağınız kalan tüm ayların bedeli sizden tahsil edilir.',
            impact: 'Hizmeti bıraksanız bile tüm taahhüt tutarını peşin ödeme riski doğar.',
            proposal: 'Kalan ayların tamamı yerine makul bir üst sınır veya yalnızca kullanılan dönem ücreti geçerli olmalıdır.',
          };
        }
        if (/depozito/.test(s) && /iade\s+edilmez/.test(s)) {
          return {
            plain: 'Erken tahliye veya çıkışta peşin verdiğiniz depozito geri ödenmez.',
            impact: 'Taşınmazda hasar olmasa bile depozitonuzu kaybetme riski oluşur.',
            proposal: 'Hasar bulunmadığı sürece depozito teslim tarihinden itibaren 14 gün içinde eksiksiz iade edilir.',
          };
        }
        if (/iade\s+edilmez|non[-\s]?refundable/.test(s)) {
          return {
            plain: 'Vazgeçme veya iptal halinde ödediğiniz bedel geri verilmez.',
            impact: 'Hizmetten veya üründen memnun kalmasanız da ödediğiniz tutarı geri alamazsınız.',
            proposal: 'Yasal 14 günlük cayma hakkı ve kullanılmayan dönem bedelinin iadesi saklıdır.',
          };
        }
        return {
          plain: 'Sözleşmeden vaktinden önce çıkmanız halinde mali ceza veya cayma bedeli uygulanır.',
          impact: 'Erken fesih durumunda beklenmedik ek ödeme yükü doğar.',
          proposal: 'Cezai şart en fazla 1 aylık bedel ile sınırlandırılır veya 30 gün önceden bildirimle cezasız çıkış tanınır.',
        };
      },
    },
    {
      id: 'unilateral',
      category: 'unilateral',
      label: 'Tek Taraflı Yetki',
      severity: 'high',
      regex:
        /(tek\s+taraflı|haber\s+vermeden|bildirimde\s+bulunmaksızın|önceden\s+bildir(?:ilmeden|meksizin)|dilediği\s+zaman[^.;\n]*(?:değiştir|güncelle|artır|iptal)|(?:ücret|fiyat|tarife)\s+güncelleme\s+hakkı|sole\s+discretion|without\s+prior\s+notice)/i,
      explain(sentence) {
        const s = sentence.toLocaleLowerCase('tr-TR');
        const hasPrice =
          /(?:^|[^\p{L}])(ücret\p{L}*|fiyat\p{L}*|tarife\p{L}*|kira\p{L}*|bedel\p{L}*|komisyon\p{L}*|zam(?:m\p{L}*|lar\p{L}*)?)(?=$|[^\p{L}])/iu.test(
            s
          );
        if (hasPrice) {
          return {
            plain: 'Karşı taraf onayınızı almadan ve üst sınır koymadan ücreti tek taraflı artırabilir.',
            impact: 'Ödediğiniz tutar haberiniz olmadan bütçenizi aşan seviyelere çıkabilir.',
            proposal: 'Ücret değişiklikleri en az 30 gün önceden yazılı bildirilir, resmi TÜFE tavanını aşamaz ve cezasız iptal hakkı tanınır.',
          };
        }
        return {
          plain: 'Kullanım koşulları, izinler veya sözleşme şartları size önceden bildirilmeden tek taraflı değiştirilebilir.',
          impact: 'Onayladığınız kurallar sonradan aleyhinize daraltılabilir.',
          proposal: 'Esaslı değişiklikler en az 30 gün önceden bildirilir; kullanıcı onaylamazsa cezasız ayrılabilir.',
        };
      },
    },
    {
      id: 'renewal',
      category: 'renewal',
      label: 'Otomatik Yenileme',
      severity: 'medium',
      regex:
        /(otomatik(?:\s+olarak)?\s+(?:yenilen|devam\s+eder)|kendiliğinden[^.;\n]*uzar|iptal\s+(?:talebi\s+iletmezseniz|edilmediği\s+takdirde)|ücretsiz\s+deneme[^.;\n]*(?:otomatik|yıllık|tahsil)|önceden\s+seçili[^.;\n]*(?:sigorta|paket)|auto[-\s]?renewal|automatically\s+renew)/i,
      explain(sentence) {
        const s = sentence.toLocaleLowerCase('tr-TR');
        if (/önceden\s+seçili/.test(s)) {
          return {
            plain: 'İstemediğiniz ek sigorta veya paket varsayılan olarak seçili geliyor.',
            impact: 'Fark etmeden onaylarsanız fazladan ek paket ücreti ödersiniz.',
            proposal: 'Tüm ek sigorta ve yan paketler varsayılan kapalı sunulur; yalnızca açık seçimle eklenir.',
          };
        }
        if (/ücretsiz\s+deneme/.test(s)) {
          return {
            plain: 'Ücretsiz deneme bittiğinde ek onay sormadan kartınızdan otomatik ücret çekilir.',
            impact: 'Denemeyi iptal etmeyi unuttuğunuz gün yüksek dönemlik tutar tahsil edilebilir.',
            proposal: 'Deneme bitiminde kullanıcıya 3 gün önce hatırlatma yapılır; açık onay olmadan ücretli plana geçilmez.',
          };
        }
        const dayM = sentence.match(/(\d+)\s*gün\s*önce/i);
        return {
          plain: dayM
            ? `Süre bitiminden ${dayM[1]} gün önce iptal etmezseniz sözleşme kendiliğinden yeni döneme uzar.`
            : 'Siz ayrıca iptal etmediğiniz sürece abonelik/sözleşme otomatik olarak yenilenir.',
          impact: 'İhbar tarihini kaçırırsanız istemediğiniz yeni bir ödeme dönemine bağlanırsınız.',
          proposal: 'Açık onay olmadan otomatik yenileme yapılmaz; dönem bitiminden 15 gün önce e-posta ile hatırlatma gönderilir.',
        };
      },
    },
    {
      id: 'privacy',
      category: 'privacy',
      label: 'Veri Paylaşımı',
      severity: 'high',
      regex:
        /((?:üçüncü\s+taraf|iş\s+ortakları|grup\s+şirketleri)[^.;\n]*(?:paylaş|devred|aktar|satıl)|konum\s+verisi|rehber\s+erişimi|anonimleştirilerek\s+saklan|yapay\s+zek[aâ]\s+(?:modeller|eğitimi)|third[-\s]?party\s+advertis|share\s+your\s+(?:personal\s+)?data)/i,
      explain(sentence) {
        const s = sentence.toLocaleLowerCase('tr-TR');
        if (/yapay\s+zek[aâ]/.test(s)) {
          return {
            plain: 'Yüklediğiniz içerik ve veriler yapay zekâ modellerini eğitmek için kullanılabilir.',
            impact: 'Kişisel notlarınız veya dosyalarınız şirketin eğitim havuzuna girebilir.',
            proposal: 'Kullanıcı içerikleri yapay zekâ modeli eğitiminde kullanılmaz (varsayılan kapalı).',
          };
        }
        if (/konum|rehber/.test(s)) {
          return {
            plain: 'Uygulama konum veya rehber verilerinize erişip başka şirketlere aktarabilir.',
            impact: 'Hareket geçmişiniz ve rehberinizdeki kişiler temel hizmet dışında paylaşılabilir.',
            proposal: 'Konum ve rehber erişimi isteğe bağlı tutulur ve üçüncü taraflara devredilmez.',
          };
        }
        return {
          plain: 'Kişisel verileriniz reklam, profilleme veya ticari amaçlarla dış taraflarla paylaşılabilir.',
          impact: 'Bilgileriniz üzerinden hedefli reklam ve istenmeyen ticari iletişim riski artar.',
          proposal: 'Kişisel veriler açık rıza olmadan reklam veya pazarlama amacıyla üçüncü taraflarla paylaşılmaz.',
        };
      },
    },
    {
      id: 'jurisdiction',
      category: 'jurisdiction',
      label: 'Yetki / Tahkim & Kısıt',
      severity: 'medium',
      regex:
        /(zorunlu\s+tahkim|dava\s+hakkından\s+feragat|(?:münhasır|tek)\s+yetkili\s+mahkeme|rekabet\s+yasağı|mesai\s+dışı[^.;\n]*(?:şirkete\s+aittir|devredilir)|binding\s+arbitration|\bindemnification\b)/i,
      explain() {
        return {
          plain: 'Uyuşmazlıkta yerel mahkeme haklarınız daraltılıyor veya iş/telif özgürlüğünüze tek taraflı kısıt konuyor.',
          impact: 'Sorun yaşadığınızda kendi şehrinizdeki Tüketici Hakem Heyetine başvurmak zorlaşabilir.',
          proposal: 'Tüketicinin yerleşim yerindeki Tüketici Hakem Heyeti ve mahkemeler yetkilidir.',
        };
      },
    },
  ];

  const HIDDEN_SIGNALS = [
    { label: 'Açılış / Kurulum Ücreti', re: /(?:açılış|kurulum|aktivasyon)\s+(?:ücreti|bedeli)|dosya\s+masrafı/i },
    { label: 'Kart Aidatı / Komisyon', re: /kart\s+aidatı|yıllık\s+aidat|komisyon\s+oran/i },
    { label: 'İndirim Geri Ödemesi', re: /kampanya\s+bozulma|indirim(?:lerin)?\s+(?:tamamı|geri)/i },
    { label: 'Noter / Şube Şartı', re: /noter\s+(?:aracılığıyla|ihtarnamesi)|şubeye\s+bizzat/i },
    { label: 'Zorunlu Tahkim', re: /zorunlu\s+tahkim|\bbinding\s+arbitration\b/i },
    { label: 'Önceden Seçili Paket', re: /önceden\s+seçili|varsayılan\s+olarak\s+(?:aktif|seçili)/i },
  ];

  function buildNegotiationTiers(finding) {
    const ideal = finding.proposal;
    const cat = finding.category;
    if (cat === 'penalty') {
      return [
        { key: 'ideal', label: 'İdeal Revize', diff: 'Direnç Gösterilebilir', tone: 'green', text: ideal },
        {
          key: 'middle',
          label: 'Orta Yol',
          diff: 'Kolay Kabul Edilir',
          tone: 'amber',
          text: 'Erken çıkış cezası en fazla 1 aylık bedel ile sınırlandırılır; hasar yoksa depozito 14 gün içinde iade edilir.',
        },
        {
          key: 'redline',
          label: 'Kırmızı Çizgi',
          diff: 'Vazgeçilmez Sınır',
          tone: 'red',
          text: 'Kalan tüm ayların peşin tahsilini ve depozito yanmasını kabul etmiyorum; düzeltilmeden onaylamam.',
        },
      ];
    }
    if (cat === 'unilateral') {
      return [
        { key: 'ideal', label: 'İdeal Revize', diff: 'Direnç Gösterilebilir', tone: 'green', text: ideal },
        {
          key: 'middle',
          label: 'Orta Yol',
          diff: 'Kolay Kabul Edilir',
          tone: 'amber',
          text: 'Değişiklikler en az 30 gün önceden bildirilir; kullanıcı onaylamazsa cezasız iptal edebilir.',
        },
        {
          key: 'redline',
          label: 'Kırmızı Çizgi',
          diff: 'Vazgeçilmez Sınır',
          tone: 'red',
          text: 'Haber vermeden ve tavan oran (TÜFE) olmadan tek taraflı fiyat veya şart değişikliğini kabul etmiyorum.',
        },
      ];
    }
    return [
      { key: 'ideal', label: 'İdeal Revize', diff: 'Direnç Gösterilebilir', tone: 'green', text: ideal },
      {
        key: 'middle',
        label: 'Orta Yol',
        diff: 'Kolay Kabul Edilir',
        tone: 'amber',
        text: 'Dönem bitiminden 15 gün önce e-posta ile hatırlatma yapılır ve dijital kanalla kolayca iptal/tercih değişimi sağlanır.',
      },
      {
        key: 'redline',
        label: 'Kırmızı Çizgi',
        diff: 'Vazgeçilmez Sınır',
        tone: 'red',
        text: 'Açık onayım olmadan otomatik uzamayı, izinsiz veri paylaşımını veya yasal hak feragatini kabul etmiyorum.',
      },
    ];
  }

  function detectContradictions(text) {
    const alerts = [];
    const days = [...new Set([...text.matchAll(/(\d+)\s*gün\s*(?:önce|içinde|ihbar)/gi)].map((m) => Number(m[1])).filter((n) => n > 0 && n <= 180))].sort((a, b) => a - b);
    if (days.length >= 2) {
      alerts.push(`Çelişen ihbar süreleri geçiyor (${days.map((d) => `${d} gün`).join(' ve ')}).`);
    }
    if (/(?:iptal\s+ed(?:ilebilir|ebilir)|ücretsiz\s+iptal)[^.\n]{0,130}(?:ancak|fakat)[^.\n]{0,130}(?:iade\s+edilmez|cayma\s+bedeli|cezai\s+şart)/i.test(text)) {
      alerts.push('Bir yandan iptal hakkı tanınırken "ancak" ile iade yasağı veya ceza ekleniyor.');
    }
    return alerts;
  }

  function redactSensitiveText(input) {
    return String(input || '')
      .replace(/\bTR\d{2}(?:[\s-]?\d{4}){5}[\s-]?\d{2}\b/gi, '[IBAN ***]')
      .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[E-POSTA ***]')
      .replace(/(?<!\d)[1-9]\d{10}(?!\d)/g, '[TCKN ***]')
      .replace(/(?<!\d)(?:(?:\+?90|0)[\s.-]*)?(?:\(?5\d{2}\)?|\(?[2-4]\d{2}\)?)[\s.-]*\d{3}[\s.-]*\d{2}[\s.-]*\d{2}(?!\d)/g, '[TELEFON ***]');
  }

  function loadRedLineRules(storedList) {
    const defaults = DEFAULT_REDLINE_RULES.map(({ id, label, type, enabled }) => ({
      id,
      label,
      type,
      enabled,
    }));

    try {
      let parsed = storedList;
      if (!Array.isArray(parsed) && global.localStorage) {
        const raw = global.localStorage.getItem(REDLINES_STORAGE_KEY);
        if (raw) parsed = JSON.parse(raw);
      }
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

  function applyFamilyRedLinePreset(presetId, currentRules = []) {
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
    const existingSet = new Set(existingCustoms.map((r) => r.keyword.toLocaleLowerCase('tr-TR')));
    const added = preset.customKeywords
      .filter((ck) => !existingSet.has(ck.keyword.toLocaleLowerCase('tr-TR')))
      .map((ck, i) => ({
        id: `rl_p_${preset.id}_${i}`,
        label: ck.label,
        keyword: ck.keyword,
        type: 'custom',
        enabled: true,
      }));
    return [...builtins, ...existingCustoms, ...added];
  }

  function applyRedLinesToFindings(findings = [], rules = []) {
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

  function extractQuickMeta(text) {
    const amounts = [...text.matchAll(/(\d{1,3}(?:\.\d{3})*(?:,\d+)?|\d+)\s*(?:tl|₺|€|\$)/gi)]
      .map((m) => m[0].trim())
      .slice(0, 2);
    const noticeM = text.match(/(\d+)\s*(?:gün|saat)\s*önce/i);
    const termM = text.match(/(\d+)\s*(?:ay|yıl)\s*(?:taahhüt|süreyle|süreli)/i);
    return {
      amountText: amounts.length ? amounts.join(' · ') : null,
      noticeText: noticeM ? noticeM[0] : null,
      termText: termM ? termM[0] : null,
    };
  }

  function analyzeTextDetailed(text, rules) {
    const cleanText = String(text || '').trim();
    if (!cleanText) {
      return {
        score: 0,
        level: 'safe',
        label: 'Güvenli',
        findings: [],
        redLineCount: 0,
        contradictions: [],
        hiddenSignals: [],
        meta: { amountText: null, noticeText: null, termText: null },
      };
    }

    const rawChunks = cleanText
      .split(/(?<=[.!?;\n])\s+/)
      .flatMap((s) => s.split(/(?=\b(?:ancak|fakat|aksi\s+takdirde)\b)/i))
      .map((s) => s.trim())
      .filter((s) => s.length >= 14);

    const findings = [];
    const seenKeys = new Set();
    let cursor = 0;

    for (const sentence of rawChunks) {
      const idx = cleanText.indexOf(sentence, cursor);
      const start = idx >= 0 ? idx : cursor;
      cursor = start + sentence.length;

      const isHarmfulNoRefund = HARMFUL_NEGATION_RE.test(sentence);
      const hasNegation = NEGATION_RE.test(sentence) && !isHarmfulNoRefund;
      if (hasNegation) continue;

      for (const rule of RISK_RULES) {
        const match = sentence.match(rule.regex);
        if (!match) continue;

        const dedupeKey = `${rule.category}::${sentence.slice(0, 60).toLocaleLowerCase('tr-TR')}`;
        if (seenKeys.has(dedupeKey)) continue;
        seenKeys.add(dedupeKey);

        const detail = rule.explain(sentence);
        const item = {
          id: `${rule.id}_${findings.length}`,
          category: rule.category,
          categoryLabel: rule.label,
          severity: rule.severity,
          matchedTerm: match[0].trim(),
          originalSentence: sentence.length > 260 ? `${sentence.slice(0, 257)}...` : sentence,
          plainTurkish: detail.plain,
          impact: detail.impact,
          proposal: detail.proposal,
          start,
        };
        item.tiers = buildNegotiationTiers(item);
        findings.push(item);
      }
    }

    const ordered = applyRedLinesToFindings(findings, rules);
    const highCount = ordered.filter((f) => f.severity === 'high').length;
    const medCount = ordered.filter((f) => f.severity === 'medium').length;
    const redLineCount = ordered.filter((f) => f.isRedLine).length;
    const contradictions = detectContradictions(cleanText);
    const hiddenSignals = HIDDEN_SIGNALS.filter((s) => s.re.test(cleanText)).map((s) => s.label);

    const rawScore = Math.min(
      100,
      highCount * 22 + medCount * 12 + redLineCount * 8 + contradictions.length * 6
    );
    let level = 'safe';
    let label = 'Güvenli';
    if (rawScore >= 40) {
      level = 'high';
      label = 'Yüksek Risk';
    } else if (rawScore >= 1) {
      level = 'medium';
      label = 'Dikkat';
    }

    return {
      score: rawScore,
      level,
      label,
      findings: ordered,
      redLineCount,
      contradictions,
      hiddenSignals,
      meta: extractQuickMeta(cleanText),
    };
  }

  function buildMessagePack(analysis, redact = false) {
    if (!analysis || !analysis.findings.length) return [];
    const bullets = analysis.findings
      .slice(0, 4)
      .map((f, i) => `${i + 1}. (${f.categoryLabel}) ${f.proposal}`);
    const disclaimer = 'Not: Hukuki danışmanlık değildir; avukatın yerini almaz.';

    const wrap = (txt) => (redact ? redactSensitiveText(txt) : txt);
    return [
      {
        id: 'polite',
        label: 'Nazik Soru (WhatsApp)',
        text: wrap(
          ['Merhaba, onaylamadan önce şu birkaç noktayı netleştirebilir miyiz?', '', ...bullets, '', disclaimer].join(
            '\n'
          )
        ),
      },
      {
        id: 'formal',
        label: 'Resmi Revize (E-posta)',
        text: wrap(
          [
            'Merhaba,',
            '',
            'Paylaştığınız metni inceledim. Her iki taraf için de adil olması adına aşağıdaki maddelerin güncellenmesini rica ederim:',
            '',
            ...bullets,
            '',
            'Güncel metni ilettiğinizde memnuniyetle onaylayabilirim.',
            '',
            disclaimer,
          ].join('\n')
        ),
      },
      {
        id: 'notice',
        label: 'İhtar / Resmi Özet',
        text: wrap(
          [
            'İMZA ÖNCESİ İTİRAZ VE REVİZE ÖZETİ',
            '',
            'Metinde aşağıdaki tek taraflı veya ağırlaştırıcı maddeler tespit edilmiştir:',
            '',
            ...bullets,
            '',
            'Bu maddeler yazılı olarak düzeltilmediği sürece ilgili hükümlere onay vermediğimi bildiririm.',
            '',
            disclaimer,
          ].join('\n')
        ),
      },
    ];
  }

  global.LexDetectorsRedLines = {
    REDLINES_STORAGE_KEY,
    DEFAULT_REDLINE_RULES,
    FAMILY_REDLINE_PRESETS,
    loadRedLineRules,
    applyFamilyRedLinePreset,
    applyRedLinesToFindings,
    scanTextWithRedLines: (text, rules) => analyzeTextDetailed(text, rules).findings,
    analyzeTextDetailed,
    buildMessagePack,
    buildQuickRevisionMessage: (a, redact) => buildMessagePack(a, redact)[0]?.text || '',
    redactSensitiveText,
  };
})(globalThis);
