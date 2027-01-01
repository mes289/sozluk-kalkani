/**
 * SözlükKalkanı — Alan Profilleri (Domain Profiles)
 * Aynı deterministik motoru günlük hayatın 4 farklı alanına göre ağırlıklandırır:
 * 1. Sözleşme & Kira
 * 2. Fatura & Gizli Maliyet
 * 3. İş, Staj & Eğitim
 * 4. Dijital İzin & Sepet (Dark Pattern)
 */

export const DOMAIN_PROFILES = [
  {
    id: 'contract_rent',
    label: 'Sözleşme & Kira',
    shortLabel: 'Sözleşme',
    description: 'Kira, yurt, abonelik, spor salonu ve hizmet sözleşmeleri',
    icon: 'Home',
    scenarioIds: ['rent', 'gym', 'clean'],
    weights: {
      penalty: 1.0,
      unilateral: 1.0,
      renewal: 1.0,
      privacy: 1.0,
      jurisdiction: 1.0,
    },
  },
  {
    id: 'billing_cost',
    label: 'Fatura & Gizli Maliyet',
    shortLabel: 'Fatura',
    description: 'İnternet, elektrik, ekstre, kampanya bozulma cezası ve taksit yükü',
    icon: 'Receipt',
    scenarioIds: ['telecom_bill', 'credit', 'clean'],
    weights: {
      penalty: 1.2,
      unilateral: 1.15,
      renewal: 1.1,
      privacy: 0.85,
      jurisdiction: 1.0,
    },
  },
  {
    id: 'work_edu',
    label: 'İş, Staj & Eğitim',
    shortLabel: 'İş & Eğitim',
    description: 'Rekabet yasağı, fikri mülkiyet devri, burs/staj erken ayrılma tazminatı',
    icon: 'Briefcase',
    scenarioIds: ['work_intern', 'course', 'clean'],
    weights: {
      penalty: 1.2,
      unilateral: 1.1,
      renewal: 0.9,
      privacy: 0.95,
      jurisdiction: 1.2,
    },
  },
  {
    id: 'digital_darkpattern',
    label: 'Dijital İzin & Sepet',
    shortLabel: 'Dijital',
    description: 'Önceden seçili sigorta, ücretsiz deneme → yıllık tahsilat, yapay zekâ veri paylaşımı',
    icon: 'ShieldAlert',
    scenarioIds: ['dark_pattern_saas', 'privacy', 'ecommerce'],
    weights: {
      penalty: 1.0,
      unilateral: 1.1,
      renewal: 1.2,
      privacy: 1.25,
      jurisdiction: 1.0,
    },
  },
];

export const DOMAIN_PROFILE_MAP = Object.fromEntries(DOMAIN_PROFILES.map((p) => [p.id, p]));

export function getDomainProfile(profileId) {
  return DOMAIN_PROFILE_MAP[profileId] || DOMAIN_PROFILES[0];
}

/**
 * Alan profillerine özel deterministik ek risk kuralları.
 * (Negation Guard ile korunur; yanlış alarm üretmez.)
 */
export const DOMAIN_EXTRA_RULES = [
  // FATURA & GİZLİ MALİYET: Kampanya bozulma / indirim geri ödemesi / açılış-kart ücreti
  {
    id: 'billing_campaign_clawback',
    profiles: ['billing_cost', 'contract_rent', 'work_edu', 'digital_darkpattern'],
    category: 'penalty',
    ruleLabel: 'Kampanya Bozulma & Gizli Ücret Kuralı',
    keywordExtractor:
      /(kampanya\s+bozulma|indirim(?:lerin)?\s+(?:tamamı|geri\s+(?:öden|tahsil))|açılış\s+ücreti|kurulum\s+(?:ücreti|bedeli)|kart\s+aidatı|dosya\s+masrafı|tarife\s+farkı)/i,
    pattern:
      /(kampanya\s+bozulma(?:\s+bedeli|\s+cezası)?|sağlanan\s+indirimlerin\s+(?:tamamı|geri)|indirim\s+tutarı\s+geri\s+tahsil|(?:açılış|kurulum|aktivasyon)\s+(?:ücreti|bedeli)[^.;\n]*(?:tahsil|yansıtılır|kesilir|alınır|ödenir)|kart\s+aidatı[^.;\n]*(?:tahsil|yansıtılır|kesilir|alınır|ödenir)|dosya\s+masrafı[^.;\n]*(?:tahsil|alınır|kesilir))/i,
    evaluate(sentence) {
      const s = sentence.toLocaleLowerCase('tr-TR');
      const hasCampaign = /kampanya\s+bozulma|indirim/.test(s);
      const hasAidat = /kart\s+aidatı|açılış|kurulum|aktivasyon|dosya\s+masrafı/.test(s);
      return {
        severity: 'high',
        plainTurkish: hasCampaign
          ? 'Taahhüt bitmeden ayrılırsanız ilk aylarda aldığınız kampanya indirimlerinin tamamı sizden topluca geri istenir.'
          : hasAidat
          ? 'Aylık faturanızın dışında açılış, kurulum, dosya masrafı veya yıllık kart aidatı gibi ek ücretler kesilir.'
          : 'Sözleşmede ana tutarın dışında gizli ek masraf veya kampanya geri ödeme yükümlülüğü yer alıyor.',
        consequence: hasCampaign
          ? 'İndirimli gördüğünüz paket, erken ayrılma anında geriye dönük birikmiş fark faturasıyla beklenmedik büyük bir borca dönüşebilir.'
          : 'İlanda görünen aylık bedelden daha yüksek bir toplam tutar ödemek zorunda kalırsınız.',
        counterProposal:
          'Açılış/kurulum ve aidat ücretleri toplam maliyete baştan açıkça yazılır; erken fesih halinde yasal sınırın üzerinde ek kampanya cezası talep edilmez.',
        suggestedQuestion:
          'Aylık tutar dışında açılış, kurulum, aidat veya kampanya bozulma bedeli çıkacak mı?',
      };
    },
  },

  // İŞ, STAJ & EĞİTİM: Rekabet yasağı & fikri mülkiyet devri
  {
    id: 'work_noncompete_ip',
    profiles: ['work_edu', 'contract_rent', 'billing_cost', 'digital_darkpattern'],
    category: 'jurisdiction',
    ruleLabel: 'Rekabet Yasağı & Fikri Mülkiyet Kuralı',
    keywordExtractor:
      /(rekabet\s+yasağı|rakip\s+(?:firmalarda|şirketlerde)\s+çalışamaz|fikri\s+mülkiyet[^.;\n]*devred|tüm\s+telif\s+hakları|mesai\s+dışı)/i,
    pattern:
      /(rekabet\s+yasağı|rakip\s+(?:firmalarda|şirketlerde)\s+çalışamaz|aynı\s+sektörde[^.;\n]*çalışamaz|fikri\s+mülkiyet(?:\s+hakları)?[^.;\n]*(?:şirkete\s+aittir|devredilir|devredilmiş\s+sayılır)|mesai\s+dışı[^.;\n]*(?:projeler|ürünler|eserler|yazılım)[^.;\n]*(?:şirkete\s+aittir|devredilir))/i,
    evaluate(sentence) {
      const s = sentence.toLocaleLowerCase('tr-TR');
      const hasNonCompete = /rekabet\s+yasağı|rakip|aynı\s+sektörde/.test(s);
      const hasIP = /fikri\s+mülkiyet|telif|mesai\s+dışı/.test(s);

      return {
        severity: 'high',
        plainTurkish: hasNonCompete
          ? 'İşten veya stajdan ayrıldıktan sonra kendi alanınızda başka bir yerde çalışmanız kısıtlanıyor.'
          : hasIP
          ? 'Çalışma saatleri dışında kendi ürettiğiniz projelerin veya tüm fikri haklarınızın sahipliği karşı tarafa geçiyor.'
          : 'İş veya eğitim sonrası özgürlüğünüzü kısıtlayan bağlayıcı bir yükümlülük yer alıyor.',
        consequence: hasNonCompete
          ? 'Ayrılmanız halinde aynı sektörde yeni bir iş bulmanız zorlaşabilir ve tazminat davası riskiyle karşılaşabilirsiniz.'
          : 'Kendi boş zamanınızda geliştirdiğiniz yazılım, tasarım veya içerikler üzerinde hak iddia edememe riski doğar.',
        counterProposal: hasIP
          ? 'Fikri mülkiyet devri yalnızca çalışma saatleri içinde ve doğrudan görev tanımı kapsamındaki işlerle sınırlıdır; çalışanın kişisel projeleri kapsam dışındadır.'
          : 'Rekabet yasağı en fazla 6 ay ve dar bir müşteri kapsamıyla sınırlıdır; karşılığında telafi ödemesi yapılmadığı sürece uygulanmaz.',
        suggestedQuestion: hasIP
          ? 'Mesai dışı kendi geliştirdiğim kişisel projelerin bu maddenin dışında olduğunu yazılı ekleyebilir miyiz?'
          : 'Rekabet yasağının süresini daraltıp sadece doğrudan müşteri gizliliğiyle sınırlayabilir miyiz?',
      };
    },
  },

  // İŞ, STAJ & EĞİTİM: Burs / staj / eğitim erken ayrılma tazminatı
  {
    id: 'work_edu_penalty',
    profiles: ['work_edu', 'contract_rent', 'billing_cost', 'digital_darkpattern'],
    category: 'penalty',
    ruleLabel: 'Eğitim / Burs / Staj Erken Ayrılma Tazminatı',
    keywordExtractor:
      /(eğitim\s+tazminatı|burs\s+(?:geri\s+ödemesi|tazminatı)|staj\s+(?:tazminatı|erken\s+ayrılma))/i,
    pattern:
      /(?:eğitim|staj|burs)\s+(?:tazminatı|bedeli|geri\s+ödemesi)[^.;\n]*(?:ödenir|tahsil|geri\s+ödenir|talep\s+edilir|zorunludur)/i,
    evaluate(sentence) {
      const m = sentence.match(/(\d{1,3}(?:\.\d{3})*(?:,\d+)?|\d+)\s*(?:tl|₺)/i);
      const amtStr = m ? m[0].trim() : null;
      return {
        severity: 'high',
        plainTurkish: amtStr
          ? `Stajı, bursu veya işi süresinden önce bırakırsanız ${amtStr} tutarında eğitim/burs tazminatı isteniyor.`
          : 'Stajı, bursu veya işi belirlenen süreden önce bırakırsanız geri ödeme tazminatı talep ediliyor.',
        consequence: amtStr
          ? `Beklenmedik bir sebeple erken ayrılmanız halinde tek seferde ${amtStr} ödeme yüküyle karşılaşabilirsiniz.`
          : 'Beklenmedik bir sebeple erken ayrıldığınızda belgelenmemiş yüksek eğitim/burs masrafları sizden istenebilir.',
        counterProposal:
          'Eğitim/burs masrafı yalnızca belgeli gerçek dış maliyetle ve çalışılan süre oranında düşülerek hesaplanır; haklı gerekçeyle ayrılmalarda tazminat alınmaz.',
        suggestedQuestion:
          'Erken ayrılma halinde eğitim/burs bedelinin yalnızca belgeli ve kalan süre oranında olmasını ekleyebilir miyiz?',
      };
    },
  },

  // DİJİTAL İZİN & SEPET (DARK PATTERN): Önceden seçili sigorta, deneme → yıllık tahsilat, AI veri eğitimi
  {
    id: 'digital_dark_pattern_trial',
    profiles: ['digital_darkpattern', 'contract_rent', 'billing_cost', 'work_edu'],
    category: 'renewal',
    ruleLabel: 'Dijital Tuzak (Dark Pattern) Kuralı',
    keywordExtractor:
      /(ücretsiz\s+deneme[^.;\n]*(?:yıllık|otomatik|tahsil)|önceden\s+seçili|varsayılan\s+olarak\s+aktif|otomatik\s+eklenen\s+sigorta|ek\s+koruma\s+sigortası)/i,
    pattern:
      /(ücretsiz\s+deneme[^.;\n]*(?:otomatik|yıllık|tahsil|ücretlendir|yenilen)|deneme\s+süresi\s+bitiminde[^.;\n]*(?:otomatik|yıllık|tahsil|kartınızdan)|önceden\s+seçili[^.;\n]*(?:sigorta|paket|hizmet|onay)|varsayılan\s+olarak\s+(?:aktif|işaretli|seçili)[^.;\n]*(?:sigorta|paket|abonelik|ücret))/i,
    evaluate(sentence) {
      const s = sentence.toLocaleLowerCase('tr-TR');
      const isPrechecked = /önceden\s+seçili|varsayılan\s+olarak/.test(s);
      return {
        severity: 'high',
        plainTurkish: isPrechecked
          ? 'Sepetinizde veya kayıt ekranında istemediğiniz ek sigorta/paket önceden işaretlenmiş olarak ücretinize ekleniyor.'
          : 'Ücretsiz deneme süresi bittiği anda size ek onay sormadan kartınızdan otomatik olarak dönemlik/yıllık ücret çekilir.',
        consequence: isPrechecked
          ? 'Fark etmeden onaylarsanız talep etmediğiniz ek sigorta veya paket için fazladan ödeme yaparsınız.'
          : 'Denemeyi iptal etmeyi unuttuğunuz gün kartınızdan tek seferde yüksek tutarlı abonelik bedeli çekilebilir.',
        counterProposal: isPrechecked
          ? 'Tüm ek sigorta ve yan paketler varsayılan olarak kapalı sunulur; yalnızca kullanıcının açık seçimiyle eklenir.'
          : 'Ücretsiz deneme bittiğinde abonelik otomatik olarak ücretli plana geçmez; kullanıcıya en az 3 gün önce hatırlatma yapılıp açık onay alınır.',
        suggestedQuestion: isPrechecked
          ? 'Önceden seçili gelen ek sigorta veya paketi çıkararak sadece ana hizmeti alabilir miyim?'
          : 'Ücretsiz deneme bitince kartımdan otomatik yıllık çekim yapılmaması için onaysız geçişi kapatabilir miyiz?',
      };
    },
  },

  // DİJİTAL İZİN: Yapay zekâ model eğitimi / SaaS içerik kullanımı
  {
    id: 'digital_ai_training',
    profiles: ['digital_darkpattern', 'work_edu', 'contract_rent', 'billing_cost'],
    category: 'privacy',
    ruleLabel: 'Yapay Zekâ & İçerik Kullanımı Kuralı',
    keywordExtractor:
      /(yapay\s+zek[aâ][^.;\n]*(?:eğit|model|geliştir)|yüklediğiniz\s+içerik[^.;\n]*(?:eğitim|lisans|dünya\s+çapında)|geri\s+alınamaz\s+lisans)/i,
    pattern:
      /(yapay\s+zek[aâ]\s+modellerini(?:n)?\s+eğit|yapay\s+zek[aâ]\s+eğitimi[^.;\n]*(?:kullanılabilir|işlenebilir)|(?:yüklediğiniz|paylaştığınız)\s+(?:dosya|belge|içerik|veri)[^.;\n]*(?:eğitimi\s+için|geri\s+alınamaz\s+lisans|telifsiz\s+lisans))/i,
    evaluate() {
      return {
        severity: 'high',
        plainTurkish:
          'Uygulamaya yüklediğiniz belgeler, mesajlar veya içerikler yapay zekâ modellerini eğitmek ve ticari kullanım için işlenebilir.',
        consequence:
          'Özel dosyalarınız, iş sırlarınız veya kişisel notlarınız geri alınamaz biçimde şirketin yapay zekâ eğitim havuzuna dahil edilebilir.',
        counterProposal:
          'Kullanıcı içerikleri yapay zekâ modeli eğitimi için kullanılmaz; kullanıcı tek tıkla veri eğitimine katılımı (opt-out) kapatabilir.',
        suggestedQuestion:
          'Yüklediğim dosya ve verilerin yapay zekâ modeli eğitiminde kullanılmamasını (opt-out) sağlayabilir miyim?',
      };
    },
  },
];
