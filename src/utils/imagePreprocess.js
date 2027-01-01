/**
 * SözlükKalkanı — İstemci Taraflı OCR Ön İşleme Pipeline'ı (Canvas 2D)
 * Karanlık, gölgeli veya hafif eğri çekilmiş sözleşme fotoğraflarını
 * tarayıcı içinde kontrast, parlaklık, döndürme ve eşikleme (threshold) ile temizler.
 */

export const DEFAULT_OCR_PREPROCESS = {
  brightness: 10, // -50 .. +80
  contrast: 30, // -40 .. +100
  threshold: 0, // 0 = kapalı, 80..220 = siyah-beyaz eşikleme
  grayscale: true,
  rotation: 0, // -10 .. +10 derece (eğrilik düzeltme)
};

function clampByte(v) {
  return v < 0 ? 0 : v > 255 ? 255 : v;
}

/**
 * Bir görsel File/Blob veya ObjectURL'den HTMLImageElement yükler.
 */
function loadImageElement(source) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    let revokeLater = null;
    img.onload = () => {
      if (revokeLater) URL.revokeObjectURL(revokeLater);
      resolve(img);
    };
    img.onerror = (err) => {
      if (revokeLater) URL.revokeObjectURL(revokeLater);
      reject(err);
    };
    if (typeof source === 'string') {
      img.src = source;
    } else {
      revokeLater = URL.createObjectURL(source);
      img.src = revokeLater;
    }
  });
}

/**
 * Görseli Canvas 2D üzerinde işler; hem önizleme DataURL'i hem de OCR'a verilecek PNG Blob'u döndürür.
 */
export async function preprocessImageForOcr(source, options = DEFAULT_OCR_PREPROCESS) {
  const opts = { ...DEFAULT_OCR_PREPROCESS, ...options };
  const img = await loadImageElement(source);

  // Çok büyük telefon fotoğraflarını makul OCR çözünürlüğüne ölçekle (maks 1800px)
  const maxDim = 1800;
  const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
  const width = Math.max(1, Math.round(img.width * scale));
  const height = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);

  // Hafif eğrilik düzeltme (rotation)
  if (opts.rotation && opts.rotation !== 0) {
    ctx.save();
    ctx.translate(width / 2, height / 2);
    ctx.rotate((opts.rotation * Math.PI) / 180);
    ctx.drawImage(img, -width / 2, -height / 2, width, height);
    ctx.restore();
  } else {
    ctx.drawImage(img, 0, 0, width, height);
  }

  // Piksel bazlı parlaklık, kontrast, gri tonlama ve eşikleme
  const imageData = ctx.getImageData(0, 0, width, height);
  const data = imageData.data;

  const brightnessOffset = (opts.brightness || 0) * 2.55;
  const contrastVal = (opts.contrast || 0) * 2.55;
  const contrastFactor = (259 * (contrastVal + 255)) / (255 * (259 - contrastVal));
  const threshold = Number(opts.threshold) || 0;
  const useGray = Boolean(opts.grayscale) || threshold > 0;

  for (let i = 0; i < data.length; i += 4) {
    let r = data[i];
    let g = data[i + 1];
    let b = data[i + 2];

    // Parlaklık + Kontrast
    r = clampByte(contrastFactor * (r + brightnessOffset - 128) + 128);
    g = clampByte(contrastFactor * (g + brightnessOffset - 128) + 128);
    b = clampByte(contrastFactor * (b + brightnessOffset - 128) + 128);

    if (useGray) {
      let lum = 0.299 * r + 0.587 * g + 0.114 * b;
      if (threshold > 0) {
        lum = lum >= threshold ? 255 : 0;
      }
      data[i] = lum;
      data[i + 1] = lum;
      data[i + 2] = lum;
    } else {
      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
    }
  }

  ctx.putImageData(imageData, 0, 0);

  const previewUrl = canvas.toDataURL('image/png');
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));

  return { previewUrl, blob, width, height };
}
