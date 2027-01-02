# Lex-Detectors

**İmza atmadan önce neye onay verdiğini 3 saniyede gör.**

Lex-Detectors, uzun ve hukuki dille yazılmış sözleşmelerdeki tek taraflı yetki, cezai şart, otomatik yenileme ve veri paylaşımı risklerini %100 tarayıcı içinde (sunucusuz, API anahtarsız, çevrimdışı) yakalayıp sade Türkçeye çeviren masaüstü odaklı bir ön kontrol aracıdır.

> **Not:** Hukuki danışmanlık değildir; avukatın yerini almaz. İmza öncesi gözden kaçabilecek riskleri fark ettiren bir ön kontrol aracıdır.

## Yerel Çalıştırma

```bash
npm install
npm run dev
```

## Test ve Üretim Derlemesi

```bash
npm test
npm run build
```

Üretim çıktısı `dist/` klasörüne (`base: './'` göreli yollarla) oluşturulur.

## Statik Yayınlama (Deploy)

### Vercel
- Projeyi Vercel'e bağlayın (veya `npx vercel` çalıştırın).
- `vercel.json` yapılandırması hazırdır (`npm run build` → `dist/`).

### GitHub Pages
- Projeyi GitHub deposuna `main` dalına gönderin.
- Depo ayarlarında **Settings → Pages → Source: GitHub Actions** seçeneğini açın.
- `.github/workflows/deploy.yml` iş akışı testleri çalıştırıp `dist/` çıktısını otomatik yayınlar.


## Tarayıcı Eklentisi (Manifest V3)

`extension/` klasöründeki eklenti, seçili metinleri ve onay kutularını tarayıcı içinde (sunucusuz, `chrome.storage.local` ile) kontrol eder.

1. Depoyu indir veya klonla (`extension/` klasörünün tam olduğundan emin ol).
2. Tarayıcıda uzantılar sayfasını aç: `brave://extensions`, `chrome://extensions` veya `edge://extensions`.
3. Sağ üstten **Geliştirici modu (Developer mode)** seçeneğini aç.
4. **Paketlenmemiş öğe yükle (Load unpacked)** butonuna bas ve `extension/` klasörünü seç.
5. Sayfada metin seçip sağ alttaki **LD** rozeti / **Sözleşmeye Bak** paneli veya sağ tık **LexDetectors ile Tara** menüsüyle kontrol et.
