/**
 * İstemci Taraflı Ekran Görüntüsü OCR Motoru (tesseract.js - Türkçe)
 * - %100 tarayıcı içinde çalışır; görsel dış sunucuya gönderilmez.
 * - Çevrimdışı ortamda dil paketi yüklenemezse veya görsel çok bulanıksa
 *   uygulamayı kilitlemeden güvenli fallback mesajı döndürür.
 */

const OCR_TIMEOUT_MS = 25000;

/**
 * @param {File|Blob} imageFile
 * @param {(progress: number, statusLabel: string) => void} [onProgress]
 * @returns {Promise<{ ok: boolean, text?: string, confidence?: number, errorMessage?: string }>}
 */
export async function extractTextFromImage(imageFile, onProgress) {
  let worker = null;
  let timedOut = false;

  const timeoutPromise = new Promise((_, reject) => {
    setTimeout(() => {
      timedOut = true;
      reject(new Error('OCR_TIMEOUT'));
    }, OCR_TIMEOUT_MS);
  });

  try {
    onProgress?.(10, 'OCR motoru başlatılıyor...');
    const { createWorker } = await import('tesseract.js');

    const runOcr = async () => {
      worker = await createWorker('tur', 1, {
        logger: (m) => {
          if (m.status === 'loading language traineddata') {
            onProgress?.(25, 'Türkçe dil modeli yükleniyor...');
          } else if (m.status === 'initializing api') {
            onProgress?.(40, 'Görsel hazırlanıyor...');
          } else if (m.status === 'recognizing text') {
            const pct = Math.min(98, Math.max(45, Math.round(45 + (m.progress || 0) * 53)));
            onProgress?.(pct, 'Metin okunuyor...');
          }
        },
      });

      const { data } = await worker.recognize(imageFile);
      return data;
    };

    const data = await Promise.race([runOcr(), timeoutPromise]);
    const cleanedText = (data?.text || '')
      .replace(/\r\n/g, '\n')
      .replace(/[ \t]+/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .trim();

    const confidence = Math.round(data?.confidence || 0);

    if (!cleanedText || cleanedText.length < 15 || confidence < 25) {
      return {
        ok: false,
        confidence,
        errorMessage:
          'Metin otomatik okunamadı; ilgili satırları aşağıya yapıştırabilir veya hazır senaryoları kullanabilirsin.',
      };
    }

    onProgress?.(100, 'Tamamlandı');
    return {
      ok: true,
      text: cleanedText,
      confidence,
    };
  } catch {
    return {
      ok: false,
      errorMessage: timedOut
        ? 'OCR zaman aşımına uğradı; ilgili satırları aşağıya yapıştırabilir veya hazır senaryoları kullanabilirsin.'
        : 'Metin otomatik okunamadı; ilgili satırları aşağıya yapıştırabilir veya hazır senaryoları kullanabilirsin.',
    };
  } finally {
    if (worker) {
      try {
        await worker.terminate();
      } catch {
        // Sessiz kapat
      }
    }
  }
}
