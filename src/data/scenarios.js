/**
 * SözlükKalkanı — Hazır Demo Senaryoları (Tüm Alan Profilleriyle Uyumlu)
 * - PRIMARY_SCENARIOS: Varsayılan Sözleşme & Kira 3 ana senaryo
 * - EXTRA_SCENARIOS: Diğer alan profilleri için gerçekçi örnek metinler + Temiz Sözleşme
 */

export const PRIMARY_SCENARIOS = [
  {
    id: 'rent',
    label: 'Ev Kiralama Sözleşmesi',
    shortLabel: 'Ev Kiralama',
    icon: 'Home',
    badge: 'Riskli',
    profileId: 'contract_rent',
    description: 'Kira kontratı, erken çıkış cezası ve yıllık artış maddesi',
    text: `KONUT KİRA SÖZLEŞMESİ (ÖZET KESİT)

Madde 1 - Taraflar ve Başlangıç: İşbu kira sözleşmesi 01.02.2026 tarihinde başlamak üzere 1 yıl süreyle düzenlenmiştir. Aylık kira bedeli 15.000 TL olup her ayın en geç 5. günü kiralayanın banka hesabına ödenir.

Madde 2 - Kira Artışı: Kiralayan, yeni kira döneminde kira bedelini piyasa koşullarına ve enflasyon beklentilerine göre tek taraflı olarak belirleme ve ücret güncelleme hakkını saklı tutar.

Madde 3 - Erken Çıkış ve Cezai Şart: Kiracının sözleşme süresi dolmadan taşınmazı tahliye etmesi veya erken çıkış yapması halinde, 3 aylık kira bedeli tutarında cezai şart ödemesi zorunludur ve peşin ödenen depozito bedeli iade edilmez.

Madde 4 - Sözleşmenin Uzaması ve İhbar: Kiracı, kira süresinin bitiminden en az 30 gün önce noter aracılığıyla yazılı bildirimde bulunmadığı takdirde işbu sözleşme aynı şartlarla 1 yıl daha kendiliğinden uzar.`,
  },
  {
    id: 'gym',
    label: 'Abonelik / Spor Salonu',
    shortLabel: 'Spor Salonu',
    icon: 'Dumbbell',
    badge: 'Riskli',
    profileId: 'contract_rent',
    description: '12 ay taahhüt, otomatik yenileme ve tek taraflı fiyat güncellemesi',
    text: `SPOR SALONU ÜYELİK VE ABONELİK SÖZLEŞMESİ

Madde 1 - Üyelik Süresi ve Ücret: İşbu üyelik sözleşmesi 15.01.2026 tarihinden itibaren 12 ay taahhüt süresini kapsar. Aylık üyelik ücreti 1.250 TL olarak belirlenmiştir.

Madde 2 - Otomatik Yenileme: Üye, taahhüt bitiş tarihinden en az 15 gün önce şubeye bizzat gelerek yazılı ihbar ile iptal talebinde bulunmadığı takdirde üyelik 1 yıl süreyle otomatik yenilenir.

Madde 3 - Erken İptal ve Cayma: Üyenin taahhüt süresi dolmadan üyeliği sonlandırması veya erken iptal talep etmesi durumunda, kalan ayların toplam bedeli cayma bedeli olarak tek seferde tahsil edilir ve kullanılmayan dönem ücretleri iade edilmez.

Madde 4 - Fiyat Değişikliği: İşletme, operasyonel maliyetlerdeki artışları gerekçe göstererek önceden haber vermeden üyelik tarifelerinde ücret güncelleme hakkını saklı tutar.`,
  },
  {
    id: 'privacy',
    label: 'Mobil Uygulama Gizlilik Metni',
    shortLabel: 'Mobil Gizlilik',
    icon: 'Smartphone',
    badge: 'Riskli',
    profileId: 'digital_darkpattern',
    description: 'Üçüncü taraf veri paylaşımı, konum/rehber erişimi ve hesap silme',
    text: `MOBİL UYGULAMA KULLANIM KOŞULLARI VE GİZLİLİK POLİTİKASI

Madde 1 - Kişisel Verilerin İşlenmesi ve Paylaşımı: Uygulamayı kullanarak ad, iletişim bilgileri ve kullanım alışkanlıklarınız dahil kişisel verilerinizin reklam, profilleme ve pazarlama faaliyetleri kapsamında iş ortakları ve üçüncü taraflarla paylaşılabilir olduğunu kabul edersiniz.

Madde 2 - Cihaz İzinleri: Uygulama, kişiselleştirilmiş öneriler sunmak ve analiz amacıyla arka planda konum verisi ile cihazınızdaki rehber erişimi kayıtlarını toplayabilir ve grup şirketlerine devredilebilir.

Madde 3 - Koşulların Güncellenmesi: Şirket, işbu gizlilik politikası ve kullanım şartlarını kullanıcıya bildirimde bulunmaksızın dilediği zaman tek taraflı değiştirme hakkını saklı tutar.

Madde 4 - Hesap Silme ve Saklama: Kullanıcı hesabını silse dahi, toplanan verilerin istatistiksel ve ticari analiz amacıyla süresiz olarak anonimleştirilerek saklanabileceği kabul edilir.`,
  },
];

export const EXTRA_SCENARIOS = [
  {
    id: 'telecom_bill',
    label: 'İnternet Faturası & Kampanya',
    shortLabel: 'İnternet Faturası',
    icon: 'Receipt',
    badge: 'Riskli',
    profileId: 'billing_cost',
    description: 'Açılış ücreti, kampanya bozulma farkı ve tek taraflı tarife artışı',
    text: `EV İNTERNETİ VE KAMPANYA TAAHHÜTNAMESİ

Madde 1 - Tarife ve Kurulum: İşbu abonelik 01.03.2026 tarihinden itibaren 12 ay taahhüt sürelidir. İlk 3 ay indirimli aylık 490 TL, sonraki aylar 790 TL olup ilk faturaya 950 TL kurulum bedeli yansıtılır.

Madde 2 - Kampanya Bozulma Bedeli: Abone taahhüt süresi dolmadan hattını iptal ettirirse, kampanya bozulma bedeli kapsamında sağlanan indirimlerin tamamı geri tahsil edilir ve kalan ayların yarısı kadar cayma bedeli yansıtılır.

Madde 3 - Tarife Güncelleme ve Yenileme: İşletme standart tarife listesini haber vermeden güncelleme hakkını saklı tutar. Süre bitiminden 15 gün önce yazılı bildirim yapılmazsa abonelik 1 yıl daha kendiliğinden uzar; ancak ilgili yönetmelik gereği 30 gün önce talep iletilmelidir.`,
  },
  {
    id: 'work_intern',
    label: 'İş & Staj Sözleşmesi',
    shortLabel: 'İş / Staj',
    icon: 'Briefcase',
    badge: 'Riskli',
    profileId: 'work_edu',
    description: 'Rekabet yasağı, mesai dışı fikri mülkiyet devri ve eğitim tazminatı',
    text: `İŞ VE UZUN DÖNEM STAJ SÖZLEŞMESİ (ÖZET)

Madde 1 - Görev ve Süre: Çalışan, 01.04.2026 itibarıyla 12 ay taahhüt ile görev yapar ve şirket politikası ile ek protokol hükümlerine uymakla yükümlüdür.

Madde 2 - Fikri Mülkiyet Devri: Çalışanın sözleşme süresince görev saatlerinde veya mesai dışı ürettiği tüm yazılım, tasarım ve fikri mülkiyet hakları süresiz olarak şirkete aittir ve devredilmiş sayılır.

Madde 3 - Rekabet Yasağı ve Eğitim Tazminatı: Çalışan işten ayrıldıktan sonra 2 yıl boyunca rekabet yasağı kapsamında rakip firmalarda çalışamaz. Süre dolmadan ayrılması halinde 45.000 TL tutarında eğitim tazminatı tahsil edilir ve uyuşmazlıklarda tek yetkili mahkeme İstanbul mahkemeleridir.`,
  },
  {
    id: 'dark_pattern_saas',
    label: 'Ücretsiz Deneme & AI SaaS',
    shortLabel: 'Deneme & AI SaaS',
    icon: 'ShieldAlert',
    badge: 'Riskli',
    profileId: 'digital_darkpattern',
    description: 'Ücretsiz deneme → otomatik yıllık çekim, önceden seçili sigorta ve AI eğitimi',
    text: `DİJİTAL ABONELİK VE YAPAY ZEKÂ HİZMET ŞARTLARI

Madde 1 - Ücretsiz Deneme ve Otomatik Tahsilat: 7 günlük ücretsiz deneme süresi bitiminde en az 24 saat önce iptal edilmezse kartınızdan otomatik olarak yıllık 3.600 TL ücret tahsil edilir ve ödenen bedel iade edilmez.

Madde 2 - Ek Paket: Ödeme ekranında önceden seçili ek koruma sigortası varsayılan olarak aktif gelir; iptal edilmediği takdirde her yıl otomatik olarak yenilenir.

Madde 3 - Yapay Zekâ ve Veri Kullanımı: Platforma yüklediğiniz belge ve içerikler yapay zekâ modellerinin eğitimi için işlenebilir; şirket kullanım şartlarını in our sole discretion without prior notice değiştirebilir ve uyuşmazlıklarda binding arbitration uygulanır.`,
  },
  {
    id: 'course',
    label: 'Kurs / Eğitim Kaydı',
    shortLabel: 'Kurs / Eğitim',
    icon: 'GraduationCap',
    badge: 'Riskli',
    profileId: 'work_edu',
    description: 'Erken bırakmada ücretin yanması, devamsızlık ve müfredat değişikliği',
    text: `EĞİTİM VE KURS KAYIT SÖZLEŞMESİ

Madde 1 - Program ve Ücret: İşbu eğitim programı 6 ay süreli olup toplam kayıt ücreti 18.000 TL (aylık 3.000 TL) olarak belirlenmiştir.

Madde 2 - Erken Bırakma ve Devamsızlık: Öğrencinin kursu erken bırakması veya devamsızlık yapması halinde ödenen kayıt ücreti iade edilmez ve kalan taksitlerin tamamı cayma bedeli olarak tahsil edilir.

Madde 3 - Müfredat ve Saat Değişikliği: Kurum, önceden bildirimde bulunmaksızın ders saatlerinde, eğitmen kadrosunda ve müfredat içeriğinde tek taraflı değiştirme hakkını saklı tutar.`,
  },
  {
    id: 'credit',
    label: 'Kredi / Taksitli Alışveriş',
    shortLabel: 'Kredi / Taksit',
    icon: 'CreditCard',
    badge: 'Riskli',
    profileId: 'billing_cost',
    description: 'Erken kapama masrafı, gecikme faizi ve ek sigorta/paket yükümlülüğü',
    text: `TAKSİTLİ ALIŞVERİŞ VE FİNANSMAN SÖZLEŞMESİ

Madde 1 - Taksit Planı: Toplam 36.000 TL tutarındaki alışveriş 12 ay taksit (aylık 3.000 TL) ile 10.02.2026 tarihinden itibaren ödenir.

Madde 2 - Erken Kapama ve Gecikme: Borcun vadesinden önce kapatılması halinde %4 oranında erken kapama masrafı uygulanır ve taksit gecikmelerinde aylık %6 gecikme faizi tahsil edilir.

Madde 3 - Ek Sigorta ve Paket: Finansman kapsamında tanımlanan ek koruma sigortası ve destek paketi zorunlu olup iptal edilmediği takdirde 1 yıl daha kendiliğinden uzar; finans kuruluşu komisyon oranlarını haber vermeden güncelleme hakkını saklı tutar.`,
  },
  {
    id: 'ecommerce',
    label: 'E-Ticaret / İade Şartları',
    shortLabel: 'E-Ticaret İade',
    icon: 'ShoppingBag',
    badge: 'Riskli',
    profileId: 'digital_darkpattern',
    description: 'Açılmış kutu istisnası, kargo gecikmesi ve tek taraflı sipariş iptali',
    text: `MESAFELİ SATIŞ VE İADE KOŞULLARI

Madde 1 - İade İstisnası: Teslim alınan elektronik veya aksesuar ürünlerinde ambalajı açılmış kutu gerekçesiyle cayma hakkı kabul edilmez ve ödenen ürün bedeli iade edilmez.

Madde 2 - Tek Taraflı İptal: Satıcı, stok veya fiyat hatası gerekçesiyle alıcıya önceden bildirimde bulunmaksızın siparişi tek taraflı iptal etme ve fiyat güncelleme hakkını saklı tutar.

Madde 3 - Pazarlama Paylaşımı: Alıcının sipariş sırasında paylaştığı telefon ve adres bilgileri reklam ve kampanya bildirimleri için iş ortakları ile üçüncü taraflarla paylaşılabilir.`,
  },
  {
    id: 'clean',
    label: 'Temiz / Dengeli Sözleşme',
    shortLabel: 'Temiz Sözleşme',
    icon: 'ShieldCheck',
    badge: 'Temiz',
    profileId: 'contract_rent',
    description: 'Riskli madde yok • Şeffaf metin',
    text: `ŞEFFAF VE DENGELİ HİZMET ABONELİK SÖZLEŞMESİ

Madde 1 - Sabit Fiyat: Aylık hizmet bedeli 299 TL olup 12 ay boyunca sabit fiyat garantisi altındadır; kayıt ücreti alınmaz ve dönem içinde ücret değiştirilemez.

Madde 2 - Özgür İptal: Kullanıcı hesap ayarlarındaki "Aboneliği İptal Et" butonunu kullanarak hiçbir gerekçe göstermeden dilediği zaman sonlandırabilir.

Madde 3 - Cayma ve İade: İptal durumunda herhangi bir cayma bedeli uygulanmaz, cezai şart tahsil edilmez ve kullanılmayan günlerin ücreti iade edilir.

Madde 4 - Yenileme: Kullanıcı dönem sonunda açıkça onay vermezse abonelik kendiliğinden uzamaz ve otomatik olarak yenilenmez.

Madde 5 - Veri Güvenliği: Kişisel verileriniz reklam veya pazarlama amacıyla üçüncü taraflarla paylaşılmaz, satılmaz ve şifreleriniz şifreli saklanır.

Madde 6 - Uyuşmazlık: Anlaşmazlık halinde kullanıcının Tüketici Hakem Heyeti başvuru hakkı saklıdır.`,
  },
];

// Geriye dönük uyumluluk için tüm senaryolar
export const SCENARIOS = PRIMARY_SCENARIOS;
export const ALL_SCENARIOS = [...PRIMARY_SCENARIOS, ...EXTRA_SCENARIOS];

export function getScenariosForProfile(profileScenarioIds = ['rent', 'gym', 'privacy']) {
  const byId = new Map(ALL_SCENARIOS.map((s) => [s.id, s]));
  const picked = profileScenarioIds.map((id) => byId.get(id)).filter(Boolean);
  return picked.length > 0 ? picked : PRIMARY_SCENARIOS;
}
