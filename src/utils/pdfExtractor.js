/**
 * İstemci Taraflı PDF Metin Çıkarıcı (pdfjs-dist)
 * - %100 tarayıcı içinde çalışır, hiçbir dosya dış sunucuya gönderilmez.
 * - Taranmış görüntü (OCR gerektiren) veya metin katmanı olmayan PDF'lerde
 *   net bir fallback uyarısı döndürür.
 */

import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

/**
 * @param {File} file
 * @returns {Promise<{ ok: boolean, text?: string, pageCount?: number, errorMessage?: string }>}
 */
export async function extractTextFromPdf(file) {
  try {
    const arrayBuffer = await file.arrayBuffer();
    const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
    const pdf = await loadingTask.promise;

    const pages = [];
    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const textContent = await page.getTextContent();
      const pageText = textContent.items
        .map((item) => ('str' in item ? item.str : ''))
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();

      if (pageText) {
        pages.push(pageText);
      }
    }

    const fullText = pages.join('\n\n').trim();
    if (!fullText || fullText.length < 20) {
      return {
        ok: false,
        pageCount: pdf.numPages,
        errorMessage:
          'Bu PDF dosyası taranmış görüntü içeriyor veya okunabilir metin katmanı bulunamadı. Metni kopyalayıp yapıştırabilir veya hazır senaryoları kullanabilirsiniz.',
      };
    }

    return {
      ok: true,
      text: fullText,
      pageCount: pdf.numPages,
    };
  } catch {
    return {
      ok: false,
      errorMessage:
        'PDF metin katmanı tarayıcıda okunamadı (şifreli veya bozuk dosya olabilir). Metni yapıştırabilir veya hazır senaryoları kullanabilirsiniz.',
    };
  }
}
