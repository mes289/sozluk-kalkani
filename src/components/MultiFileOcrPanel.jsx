import { useEffect, useRef, useState } from 'react';
import {
  Upload,
  ArrowUp,
  ArrowDown,
  Trash2,
  Play,
  FileText,
  Image as ImageIcon,
  Sliders,
  CheckCircle2,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { DEFAULT_OCR_PREPROCESS, preprocessImageForOcr } from '../utils/imagePreprocess';

/**
 * Çok Sayfa PDF & Galeri Kuyruğu + OCR Ön İşleme Pipeline'ı
 * - Birden fazla PDF, PNG/JPG/WEBP veya TXT dosyasını kuyruğa alır
 * - Sıra değiştirme (yukarı/aşağı), ilerleme durumu ve tek birleşik analiz raporu
 * - Görseller için kontrast, parlaklık, eşikleme (threshold) ve eğrilik düzeltme + Ham vs İşlenmiş önizleme
 */
export default function MultiFileOcrPanel({ onCombinedTextReady }) {
  const inputRef = useRef(null);
  const [queue, setQueue] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [preprocessOpts, setPreprocessOpts] = useState(DEFAULT_OCR_PREPROCESS);
  const [processedPreviewUrl, setProcessedPreviewUrl] = useState(null);
  const [isProcessingQueue, setIsProcessingQueue] = useState(false);
  const [queueNotice, setQueueNotice] = useState(null);

  const selectedItem = queue.find((item) => item.id === selectedId) || null;

  // Seçili görsel için canlı Ham vs İşlenmiş önizleme üret
  useEffect(() => {
    let active = true;
    if (!selectedItem || selectedItem.kind !== 'image') {
      setProcessedPreviewUrl(null);
      return;
    }

    preprocessImageForOcr(selectedItem.file, preprocessOpts)
      .then((res) => {
        if (active) setProcessedPreviewUrl(res.previewUrl);
      })
      .catch(() => {
        if (active) setProcessedPreviewUrl(null);
      });

    return () => {
      active = false;
    };
  }, [selectedItem, preprocessOpts]);

  const addFiles = (fileList) => {
    const incoming = Array.from(fileList || []);
    if (incoming.length === 0) return;

    const newItems = incoming.map((file) => {
      const nameLower = (file.name || '').toLowerCase();
      const isPdf = nameLower.endsWith('.pdf') || file.type === 'application/pdf';
      const isImage = file.type?.startsWith('image/') || /\.(png|jpe?g|webp)$/i.test(nameLower);
      const kind = isPdf ? 'pdf' : isImage ? 'image' : 'txt';
      return {
        id: `q_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        file,
        name: file.name || 'Adsız Dosya',
        kind,
        previewUrl: isImage ? URL.createObjectURL(file) : null,
        status: 'pending', // 'pending' | 'processing' | 'done' | 'error'
        progress: 0,
        extractedText: '',
        confidence: null,
        error: null,
      };
    });

    setQueue((prev) => {
      const next = [...prev, ...newItems];
      if (!selectedId) {
        const firstImg = newItems.find((i) => i.kind === 'image');
        if (firstImg) setSelectedId(firstImg.id);
      }
      return next;
    });
    setQueueNotice(null);
  };

  const moveItem = (idx, dir) => {
    setQueue((prev) => {
      const target = idx + dir;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      [copy[idx], copy[target]] = [copy[target], copy[idx]];
      return copy;
    });
  };

  const removeItem = (id) => {
    setQueue((prev) => {
      const target = prev.find((i) => i.id === id);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((i) => i.id !== id);
    });
    if (selectedId === id) setSelectedId(null);
  };

  const updateItem = (id, patch) => {
    setQueue((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  };

  const handleRunQueue = async () => {
    if (queue.length === 0 || isProcessingQueue) return;
    setIsProcessingQueue(true);
    setQueueNotice(null);

    const collectedTexts = [];

    for (const item of queue) {
      updateItem(item.id, { status: 'processing', progress: 12, error: null });

      try {
        if (item.kind === 'txt') {
          const text = await item.file.text();
          updateItem(item.id, { status: 'done', progress: 100, extractedText: text });
          if (text.trim()) collectedTexts.push(`--- ${item.name} ---\n${text.trim()}`);
        } else if (item.kind === 'pdf') {
          const { extractTextFromPdf } = await import('../utils/pdfExtractor');
          const res = await extractTextFromPdf(item.file);
          if (res.ok && res.text) {
            updateItem(item.id, { status: 'done', progress: 100, extractedText: res.text });
            collectedTexts.push(`--- ${item.name} (${res.pageCount} sayfa) ---\n${res.text}`);
          } else {
            updateItem(item.id, {
              status: 'error',
              progress: 0,
              error: res.errorMessage || 'PDF okunamadı.',
            });
          }
        } else if (item.kind === 'image') {
          // Ön işleme pipeline'ından geçirip OCR'a gönder
          const preprocessed = await preprocessImageForOcr(item.file, preprocessOpts);
          const { extractTextFromImage } = await import('../utils/ocrExtractor');
          const ocrRes = await extractTextFromImage(preprocessed.blob || item.file, (pct) => {
            updateItem(item.id, { progress: pct });
          });

          if (ocrRes.ok && ocrRes.text) {
            updateItem(item.id, {
              status: 'done',
              progress: 100,
              extractedText: ocrRes.text,
              confidence: ocrRes.confidence,
            });
            collectedTexts.push(`--- ${item.name} (OCR %${ocrRes.confidence}) ---\n${ocrRes.text}`);
          } else {
            updateItem(item.id, {
              status: 'error',
              progress: 0,
              error: ocrRes.errorMessage || 'Görselden metin çıkarılamadı.',
            });
          }
        }
      } catch {
        updateItem(item.id, { status: 'error', progress: 0, error: 'Dosya işlenirken hata oluştu.' });
      }
    }

    setIsProcessingQueue(false);

    if (collectedTexts.length > 0) {
      const merged = collectedTexts.join('\n\n');
      setQueueNotice({
        type: 'ok',
        text: `${collectedTexts.length} belge birleştirildi ve tek raporda analiz edildi.`,
      });
      onCombinedTextReady?.(merged);
    } else {
      setQueueNotice({
        type: 'warn',
        text: 'Kuyruktaki dosyalardan metin çıkarılamadı. Ön işleme ayarlarını (parlaklık/kontrast/eşikleme) deneyin veya metni yapıştırın.',
      });
    }
  };

  return (
    <div className="h-full overflow-y-auto p-3.5 space-y-3.5">
      {/* Dosya Ekleme Kutusu */}
      <div
        onClick={() => inputRef.current?.click()}
        className="p-3 rounded-lg border border-dashed cursor-pointer flex items-center justify-between gap-3 transition-colors"
        style={{ borderColor: 'var(--sk-border-strong)', backgroundColor: 'var(--sk-bg)' }}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <Upload className="w-4 h-4 shrink-0" style={{ color: 'var(--sk-accent-soft)' }} />
          <div className="min-w-0">
            <p className="text-xs font-medium truncate" style={{ color: 'var(--sk-text-strong)' }}>
              Çoklu PDF, ekran görüntüsü veya .txt dosyaları ekle
            </p>
            <p className="text-[11px] truncate" style={{ color: 'var(--sk-muted)' }}>
              Sırayı düzenleyin, tek birleşik analiz raporu üretin
            </p>
          </div>
        </div>
        <span className="px-2.5 py-1 text-[11px] font-medium sk-btn-ghost shrink-0">
          + Dosya Ekle
        </span>
        <input
          ref={inputRef}
          type="file"
          multiple
          accept=".txt,.pdf,.png,.jpg,.jpeg,.webp,text/plain,application/pdf,image/png,image/jpeg,image/webp"
          className="hidden"
          onChange={(e) => {
            addFiles(e.target.files);
            e.target.value = '';
          }}
        />
      </div>

      {/* Kuyruk Listesi */}
      {queue.length > 0 && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span
              className="text-[11px] font-semibold uppercase tracking-wider"
              style={{ color: 'var(--sk-muted)' }}
            >
              Belge Kuyruğu ({queue.length})
            </span>
            <button
              type="button"
              disabled={isProcessingQueue}
              onClick={handleRunQueue}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium sk-btn-primary cursor-pointer disabled:opacity-50"
            >
              {isProcessingQueue ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  İşleniyor...
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5" />
                  Kuyruğu Tara ve Birleştir
                </>
              )}
            </button>
          </div>

          <div className="space-y-1.5">
            {queue.map((item, idx) => {
              const isSelected = selectedId === item.id;
              return (
                <div
                  key={item.id}
                  onClick={() => item.kind === 'image' && setSelectedId(item.id)}
                  className="p-2 rounded-lg border flex items-center justify-between gap-2 transition-colors"
                  style={{
                    backgroundColor: isSelected ? 'var(--sk-hover)' : 'var(--sk-bg)',
                    borderColor: isSelected ? 'var(--sk-accent-soft)' : 'var(--sk-border)',
                    cursor: item.kind === 'image' ? 'pointer' : 'default',
                  }}
                >
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <span
                      className="text-[10px] font-mono-tabular px-1.5 py-0.5 rounded"
                      style={{ backgroundColor: 'var(--sk-surface-2)', color: 'var(--sk-muted)' }}
                    >
                      {idx + 1}
                    </span>
                    {item.kind === 'image' ? (
                      <ImageIcon className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--sk-accent-soft)' }} />
                    ) : (
                      <FileText className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--sk-amber)' }} />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-medium truncate" style={{ color: 'var(--sk-text)' }}>
                        {item.name}
                      </div>
                      {item.status === 'processing' && (
                        <div className="w-full h-1 rounded-full mt-1 overflow-hidden bg-black/25">
                          <div
                            className="h-full transition-all"
                            style={{
                              width: `${item.progress}%`,
                              backgroundColor: 'var(--sk-accent)',
                            }}
                          />
                        </div>
                      )}
                      {item.error && (
                        <div className="text-[10px] truncate" style={{ color: 'var(--sk-amber)' }}>
                          {item.error}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {item.status === 'done' && (
                      <CheckCircle2 className="w-3.5 h-3.5" style={{ color: 'var(--sk-green)' }} />
                    )}
                    {item.status === 'error' && (
                      <AlertCircle className="w-3.5 h-3.5" style={{ color: 'var(--sk-amber)' }} />
                    )}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        moveItem(idx, -1);
                      }}
                      disabled={idx === 0 || isProcessingQueue}
                      title="Yukarı taşı"
                      className="p-1 rounded sk-btn-ghost disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowUp className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        moveItem(idx, 1);
                      }}
                      disabled={idx === queue.length - 1 || isProcessingQueue}
                      title="Aşağı taşı"
                      className="p-1 rounded sk-btn-ghost disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowDown className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        removeItem(item.id);
                      }}
                      disabled={isProcessingQueue}
                      title="Kaldır"
                      className="p-1 rounded sk-btn-ghost disabled:opacity-30 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* OCR Ön İşleme Pipeline'ı (Ham vs İşlenmiş Farkı) */}
      <div
        className="p-3 rounded-lg border space-y-2.5"
        style={{ backgroundColor: 'var(--sk-bg)', borderColor: 'var(--sk-border)' }}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold" style={{ color: 'var(--sk-text-strong)' }}>
            <Sliders className="w-3.5 h-3.5" style={{ color: 'var(--sk-accent-soft)' }} />
            OCR Ön İşleme Pipeline&apos;ı
          </div>
          <button
            type="button"
            onClick={() => setPreprocessOpts(DEFAULT_OCR_PREPROCESS)}
            className="text-[11px] hover:underline cursor-pointer"
            style={{ color: 'var(--sk-accent-soft)' }}
          >
            Varsayılana Dön
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2.5 text-[11px]">
          <label className="space-y-1">
            <div className="flex justify-between" style={{ color: 'var(--sk-muted)' }}>
              <span>Parlaklık</span>
              <span className="font-mono-tabular">{preprocessOpts.brightness}</span>
            </div>
            <input
              type="range"
              min={-50}
              max={80}
              value={preprocessOpts.brightness}
              onChange={(e) =>
                setPreprocessOpts((p) => ({ ...p, brightness: Number(e.target.value) }))
              }
              className="w-full"
            />
          </label>

          <label className="space-y-1">
            <div className="flex justify-between" style={{ color: 'var(--sk-muted)' }}>
              <span>Kontrast</span>
              <span className="font-mono-tabular">{preprocessOpts.contrast}</span>
            </div>
            <input
              type="range"
              min={-40}
              max={100}
              value={preprocessOpts.contrast}
              onChange={(e) =>
                setPreprocessOpts((p) => ({ ...p, contrast: Number(e.target.value) }))
              }
              className="w-full"
            />
          </label>

          <label className="space-y-1">
            <div className="flex justify-between" style={{ color: 'var(--sk-muted)' }}>
              <span>Eşikleme (S/B)</span>
              <span className="font-mono-tabular">
                {preprocessOpts.threshold === 0 ? 'Kapalı' : preprocessOpts.threshold}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={220}
              step={10}
              value={preprocessOpts.threshold}
              onChange={(e) =>
                setPreprocessOpts((p) => ({ ...p, threshold: Number(e.target.value) }))
              }
              className="w-full"
            />
          </label>

          <label className="space-y-1">
            <div className="flex justify-between" style={{ color: 'var(--sk-muted)' }}>
              <span>Eğrilik (°)</span>
              <span className="font-mono-tabular">{preprocessOpts.rotation}°</span>
            </div>
            <input
              type="range"
              min={-10}
              max={10}
              step={1}
              value={preprocessOpts.rotation}
              onChange={(e) =>
                setPreprocessOpts((p) => ({ ...p, rotation: Number(e.target.value) }))
              }
              className="w-full"
            />
          </label>
        </div>

        {/* Ham vs İşlenmiş Önizleme */}
        {selectedItem && selectedItem.kind === 'image' ? (
          <div className="grid grid-cols-2 gap-2 pt-1">
            <div className="space-y-1">
              <span className="text-[10px] uppercase tracking-wider" style={{ color: 'var(--sk-dim)' }}>
                Ham Görsel
              </span>
              <img
                src={selectedItem.previewUrl}
                alt="Ham ekran görüntüsü"
                className="w-full h-28 object-contain rounded border bg-black/30"
                style={{ borderColor: 'var(--sk-border)' }}
              />
            </div>
            <div className="space-y-1">
              <span className="text-[10px] uppercase tracking-wider" style={{ color: 'var(--sk-green)' }}>
                İşlenmiş (OCR Hazır)
              </span>
              {processedPreviewUrl ? (
                <img
                  src={processedPreviewUrl}
                  alt="İşlenmiş ekran görüntüsü"
                  className="w-full h-28 object-contain rounded border bg-black/30"
                  style={{ borderColor: 'var(--sk-green-border)' }}
                />
              ) : (
                <div
                  className="w-full h-28 rounded border flex items-center justify-center text-[11px]"
                  style={{ borderColor: 'var(--sk-border)', color: 'var(--sk-dim)' }}
                >
                  Hazırlanıyor...
                </div>
              )}
            </div>
          </div>
        ) : (
          <p className="text-[11px]" style={{ color: 'var(--sk-dim)' }}>
            Ham ve işlenmiş farkını görmek için kuyruğa bir fotoğraf/ekran görüntüsü ekleyin.
          </p>
        )}
      </div>

      {queueNotice && (
        <div
          className="px-3 py-2 rounded-lg border text-xs"
          style={{
            backgroundColor: queueNotice.type === 'ok' ? 'var(--sk-green-bg)' : 'var(--sk-amber-bg)',
            borderColor:
              queueNotice.type === 'ok' ? 'var(--sk-green-border)' : 'var(--sk-amber-border)',
            color: queueNotice.type === 'ok' ? 'var(--sk-green)' : 'var(--sk-amber)',
          }}
        >
          {queueNotice.text}
        </div>
      )}
    </div>
  );
}
