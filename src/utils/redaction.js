/**
 * SözlükKalkanı — Sansürlü Paylaşım Modu (PII Maskeleme)
 * Aileye veya arkadaşa rapor paylaşmadan önce TCKN, IBAN, telefon, e-posta,
 * adres ve etiketli kişi isimlerini tek tıkla istemci içinde maskeler.
 */

export function redactSensitiveText(input) {
  if (!input || typeof input !== 'string') {
    return {
      text: '',
      stats: { total: 0, tckn: 0, iban: 0, phone: 0, email: 0, address: 0, name: 0 },
    };
  }

  let out = input;
  const stats = { total: 0, tckn: 0, iban: 0, phone: 0, email: 0, address: 0, name: 0 };

  // 1. IBAN (TR ile başlayan 26 karakterlik IBAN — boşluklu veya bitişik)
  out = out.replace(/\bTR\d{2}(?:[\s-]?\d{4}){5}[\s-]?\d{2}\b/gi, () => {
    stats.iban += 1;
    stats.total += 1;
    return '[IBAN ***]';
  });

  // 2. E-posta adresleri
  out = out.replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, () => {
    stats.email += 1;
    stats.total += 1;
    return '[E-POSTA ***]';
  });

  // 3. T.C. Kimlik No (11 haneli, 0 ile başlamayan sayılar — telefon maskesinden önce)
  out = out.replace(/(?<!\d)[1-9]\d{10}(?!\d)/g, () => {
    stats.tckn += 1;
    stats.total += 1;
    return '[TCKN ***]';
  });

  // 4. Telefon numaraları (Türkiye GSM & sabit hat)
  out = out.replace(
    /(?<!\d)(?:(?:\+?90|0)[\s.-]*)?(?:\(?5\d{2}\)?|\(?[2-4]\d{2}\)?)[\s.-]*\d{3}[\s.-]*\d{2}[\s.-]*\d{2}(?!\d)/g,
    () => {
      stats.phone += 1;
      stats.total += 1;
      return '[TELEFON ***]';
    }
  );

  // 5. Etiketli Adres satırları ve mahalle/cadde/sokak kalıpları
  out = out.replace(/((?:Açık\s+)?Adres\s*[:\-]\s*)([^\n]+)/gi, (_, prefix) => {
    stats.address += 1;
    stats.total += 1;
    return `${prefix}[ADRES ***]`;
  });
  out = out.replace(
    /\b[A-ZÇĞİÖŞÜa-zçğıöşü0-9]+\s+(?:Mahallesi|Mah\.|Caddesi|Cad\.|Sokağı|Sokak|Sok\.|Bulvarı|Blv\.)[^.\n;]{0,70}/g,
    () => {
      stats.address += 1;
      stats.total += 1;
      return '[ADRES ***]';
    }
  );

  // 6. Etiketli taraf/kişi isimleri (Kiracı: Ahmet Yılmaz, Ad Soyad: ...)
  out = out.replace(
    /((?:Kiracı|Kiralayan|Ad\s*Soyad|Adı\s*Soyadı|Müşteri|Çalışan|Öğrenci|Üye|Alıcı|Satıcı|Kefil)\s*[:\-]\s*)([A-ZÇĞİÖŞÜ][a-zçğıöşü]+(?:\s+[A-ZÇĞİÖŞÜ][a-zçğıöşü]+){1,2})/g,
    (_, prefix) => {
      stats.name += 1;
      stats.total += 1;
      return `${prefix}[İSİM ***]`;
    }
  );

  return { text: out, stats };
}
