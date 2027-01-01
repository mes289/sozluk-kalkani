import { redactSensitiveText } from './redaction.js';

/**
 * SözlükKalkanı — Tek Sayfa PNG Özet Kartı Üreticisi (Canvas 2D, %100 İstemci Taraflı)
 * Risk skoru, 3'lü etki şeridi, en kritik 3 madde ve tarih/iptal özetini
 * tek bir 1200x675 PNG görsel kartı olarak dışa aktarır. (Sansürlü paylaşım destekli)
 */

function wrapCanvasText(ctx, text, maxWidth, maxLines = 2) {
  const words = String(text || '').split(/\s+/);
  const lines = [];
  let current = '';

  for (const w of words) {
    const test = current ? `${current} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = w;
      if (lines.length >= maxLines) break;
    } else {
      current = test;
    }
  }
  if (current && lines.length < maxLines) lines.push(current);
  if (lines.length === maxLines && words.join(' ').length > lines.join(' ').length + 3) {
    lines[maxLines - 1] = `${lines[maxLines - 1].replace(/[.,;:\s]+$/, '')}...`;
  }
  return lines;
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/**
 * @param {object} result - analyzeContract sonucu
 * @param {Array} orderedFindings - Kırmızı Çizgi sıralı maddeler
 * @param {'dark'|'light'} mode
 * @returns {Promise<Blob>}
 */
export async function renderSummaryCardPng(
  result,
  orderedFindings,
  mode = 'dark',
  options = {}
) {
  const redact = Boolean(options?.redact);
  const safeText = (str) => (redact ? redactSensitiveText(String(str || '')).text : String(str || ''));
  const W = 1200;
  const H = 675;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  const isLight = mode === 'light';
  const palette = {
    bg: isLight ? '#F4F6F9' : '#0E1117',
    surface: isLight ? '#FFFFFF' : '#151B24',
    surface2: isLight ? '#E9EEF5' : '#11161F',
    border: isLight ? '#D4DCE7' : '#232C3B',
    textStrong: isLight ? '#0B1220' : '#E8EEF5',
    text: isLight ? '#1F2937' : '#D6DCE5',
    muted: isLight ? '#4A586B' : '#8B95A5',
    blue: isLight ? '#1D4ED8' : '#7AA2C9',
    red: isLight ? '#C53030' : '#E06C75',
    amber: isLight ? '#B45309' : '#D6A84F',
    green: isLight ? '#0F766E' : '#5FB38B',
  };

  // Arka plan
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, W, H);

  // Üst başlık şeridi
  ctx.fillStyle = palette.surface2;
  ctx.fillRect(0, 0, W, 86);
  ctx.strokeStyle = palette.border;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, 86);
  ctx.lineTo(W, 86);
  ctx.stroke();

  // Marka & Belge Türü
  ctx.fillStyle = palette.textStrong;
  ctx.font = '700 24px Inter, Segoe UI, sans-serif';
  ctx.fillText('LexDetectors', 42, 42);

  ctx.fillStyle = palette.muted;
  ctx.font = '500 13px Inter, Segoe UI, sans-serif';
  ctx.fillText(
    `${result.contractType?.label || 'Sözleşme'} · Ön Kontrol Özet Kartı · ${new Date().toLocaleDateString('tr-TR')}${
      redact ? ' · Sansürlü Paylaşım' : ''
    }`,
    42,
    66
  );

  // Sağ üst Skor Rozeti
  const trap = result.trapScore || { score: 0, label: 'Güvenli', level: 'safe' };
  const scoreColor =
    trap.level === 'high' ? palette.red : trap.level === 'medium' ? palette.amber : palette.green;
  drawRoundedRect(ctx, W - 260, 20, 218, 46, 10);
  ctx.fillStyle = palette.surface;
  ctx.fill();
  ctx.strokeStyle = scoreColor;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = scoreColor;
  ctx.font = '700 18px JetBrains Mono, Consolas, monospace';
  ctx.fillText(`${trap.score}/100 · ${trap.label}`, W - 242, 49);

  // 3'lü Canlı Etki Şeridi
  const impact = result.impactSummary || {
    year1Total: { value: 'Belirtilmemiş', sub: '' },
    worstCase: { value: 'Ek ceza yok', sub: '' },
    trapRatio: { value: `%${trap.score}`, sub: trap.label },
  };
  const metricCards = [
    { label: '1. YIL TOPLAM ÇIKIŞ', value: impact.year1Total.value, color: palette.blue },
    { label: 'EN KÖTÜ SENARYO (CEZA + DEPOZİTO)', value: impact.worstCase.value, color: palette.red },
    { label: 'GİZLİ MALİYET / TUZAK ORANI', value: impact.trapRatio.value, color: scoreColor },
  ];

  const cardW = 356;
  metricCards.forEach((mc, i) => {
    const x = 42 + i * (cardW + 24);
    drawRoundedRect(ctx, x, 108, cardW, 82, 12);
    ctx.fillStyle = palette.surface;
    ctx.fill();
    ctx.strokeStyle = palette.border;
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = palette.muted;
    ctx.font = '600 11px Inter, Segoe UI, sans-serif';
    ctx.fillText(mc.label, x + 18, 134);

    ctx.fillStyle = mc.color;
    ctx.font = '700 18px JetBrains Mono, Consolas, monospace';
    const valLine = wrapCanvasText(ctx, mc.value, cardW - 36, 1)[0] || mc.value;
    ctx.fillText(valLine, x + 18, 168);
  });

  // En Kritik 3 Madde
  ctx.fillStyle = palette.muted;
  ctx.font = '600 12px Inter, Segoe UI, sans-serif';
  ctx.fillText('EN KRİTİK MADDELER', 42, 224);

  const top3 = (orderedFindings || result.findings || []).slice(0, 3);
  if (top3.length === 0) {
    drawRoundedRect(ctx, 42, 238, W - 84, 90, 12);
    ctx.fillStyle = palette.surface;
    ctx.fill();
    ctx.strokeStyle = palette.green;
    ctx.stroke();
    ctx.fillStyle = palette.green;
    ctx.font = '600 16px Inter, Segoe UI, sans-serif';
    ctx.fillText('Riskli veya tuzak madde tespit edilmedi — metin dengeli görünüyor.', 64, 290);
  } else {
    top3.forEach((f, idx) => {
      const y = 238 + idx * 94;
      drawRoundedRect(ctx, 42, y, W - 84, 82, 12);
      ctx.fillStyle = palette.surface;
      ctx.fill();
      ctx.strokeStyle = palette.border;
      ctx.lineWidth = 1;
      ctx.stroke();

      const badgeColor = f.severity === 'high' ? palette.red : palette.amber;
      ctx.fillStyle = badgeColor;
      ctx.fillRect(42, y + 14, 4, 54);

      ctx.font = '600 13px Inter, Segoe UI, sans-serif';
      const title = `${idx + 1}. ${f.categoryLabel}${f.isRedLine ? ' · [KIRMIZI ÇİZGİ]' : ''} · Satır #${f.lineNumber || 1}`;
      ctx.fillText(title, 62, y + 28);

      ctx.fillStyle = palette.text;
      ctx.font = '400 13.5px Inter, Segoe UI, sans-serif';
      const lines = wrapCanvasText(ctx, safeText(f.plainTurkish), W - 130, 2);
      lines.forEach((ln, li) => {
        ctx.fillText(ln, 62, y + 50 + li * 19);
      });
    });
  }

  // Alt Tarih / İptal Özeti Şeridi
  const infoY = 532;
  drawRoundedRect(ctx, 42, infoY, W - 84, 68, 12);
  ctx.fillStyle = palette.surface2;
  ctx.fill();
  ctx.strokeStyle = palette.border;
  ctx.stroke();

  const cancelText = result.cancellationWindow?.lastCancelDateFormatted
    ? `Tahmini Son İptal: ${result.cancellationWindow.lastCancelDateFormatted} (${result.moneyAndDates?.cancelDeadline || 'İhbar'})`
    : `İptal / İhbar: ${result.moneyAndDates?.cancelDeadline || 'Metinde belirtilmemiş'}`;
  const costText = `Aylık / Toplam: ${result.moneyAndDates?.monthlyCost || 'Metinde belirtilmemiş'}`;

  ctx.fillStyle = palette.textStrong;
  ctx.font = '600 13px JetBrains Mono, Consolas, monospace';
  ctx.fillText(costText, 62, infoY + 29);
  ctx.fillStyle = palette.amber;
  ctx.fillText(cancelText, 62, infoY + 52);

  // Alt Yasal Uyarı
  ctx.fillStyle = palette.muted;
  ctx.font = '500 12px Inter, Segoe UI, sans-serif';
  ctx.fillText(
    'Hukuki danışmanlık değildir; avukatın yerini almaz. LexDetectors · SözlükKalkanı Kural Motoru.',
    42,
    642
  );

  return await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}
