import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Home,
  Dumbbell,
  Smartphone,
  Receipt,
  Briefcase,
  ShieldAlert,
  GraduationCap,
  CreditCard,
  ShoppingBag,
  ShieldCheck,
  Upload,
  ScanSearch,
  Edit3,
  Highlighter,
  Layers,
  AlertCircle,
  Image as ImageIcon,
  X,
  Focus,
  ChevronRight,
} from 'lucide-react';
import { getScenariosForProfile } from '../data/scenarios';
import { DOMAIN_PROFILES, getDomainProfile } from '../engine/domainProfiles';
import MultiFileOcrPanel from './MultiFileOcrPanel';
import { USER_DECISIONS } from '../utils/decisionStorage';

const ICON_MAP = {
  Home,
  Dumbbell,
  Smartphone,
  Receipt,
  Briefcase,
  ShieldAlert,
  GraduationCap,
  CreditCard,
  ShoppingBag,
  ShieldCheck,
};

const DECISION_SHORT_MAP = Object.fromEntries(USER_DECISIONS.map((d) => [d.id, d]));

/**
 * Satır Numaralı, Erişilebilir ve Odak Karartmalı (Spotlight) İşaretli Metin
 * - Yalnızca renge bağlı kalmaz (alt çizgi stili: düz/kesikli/noktalı + karar etiketi)
 * - Spotlight modu açıkken odaklanan satır dışındaki satırlar hafif soluklaşır
 */
function HighlightedPreview({
  text,
  highlights,
  focusedEvidence,
  onHighlightClick,
  decisionMap = {},
  spotlightMode = false,
}) {
  if (!text) {
    return (
      <div
        className="h-full flex items-center justify-center text-sm"
        style={{ color: 'var(--sk-dim)' }}
      >
        Önizlenecek belge metni bulunmuyor.
      </div>
    );
  }

  const lines = text.split('\n');
  let charCursor = 0;
  const hasSpotlightTarget = Boolean(spotlightMode && focusedEvidence?.lineNumber);

  return (
    <div className="space-y-2 text-[14.5px] leading-7">
      {lines.map((lineText, idx) => {
        const lineNum = idx + 1;
        const lineStart = charCursor;
        const lineEnd = lineStart + lineText.length;
        charCursor = lineEnd + 1;

        const lineHighlights = (highlights || [])
          .filter((h) => h.end > lineStart && h.start < lineEnd)
          .sort((a, b) => a.start - b.start);

        const isLineFocused = focusedEvidence && focusedEvidence.lineNumber === lineNum;
        const isDimmed =
          (hasSpotlightTarget && !isLineFocused) ||
          (spotlightMode && !hasSpotlightTarget && lineHighlights.length === 0 && lineText.trim().length > 0);

        const segments = [];
        let segCursor = lineStart;

        lineHighlights.forEach((h, hIdx) => {
          const hs = Math.max(h.start, segCursor);
          const he = Math.min(h.end, lineEnd);

          if (hs > segCursor) {
            segments.push(
              <span key={`p-${hIdx}`} style={{ color: 'var(--sk-text)' }}>
                {text.slice(segCursor, hs)}
              </span>
            );
          }

          if (he > hs) {
            const isHigh = h.severity === 'high';
            const isSafe = h.severity === 'safe';
            const isMarkFocused =
              focusedEvidence &&
              ((focusedEvidence.findingId && focusedEvidence.findingId === h.findingId) ||
                focusedEvidence.start === h.start);

            const decisionObj = h.findingId ? DECISION_SHORT_MAP[decisionMap[h.findingId]] : null;

            segments.push(
              <mark
                key={`m-${hIdx}`}
                data-evidence-start={h.start}
                data-evidence-finding={h.findingId || ''}
                role={h.findingId ? 'button' : undefined}
                tabIndex={h.findingId ? 0 : undefined}
                title={h.findingId ? 'Sağdaki açıklamasına git' : undefined}
                onClick={() => h.findingId && onHighlightClick?.(h.findingId)}
                onKeyDown={(e) => {
                  if (h.findingId && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault();
                    onHighlightClick?.(h.findingId);
                  }
                }}
                className={`rounded px-1 py-0.5 transition-all ${
                  h.findingId ? 'cursor-pointer hover:brightness-110' : ''
                } ${isMarkFocused ? 'sk-evidence-pulse' : ''}`}
                style={{
                  backgroundColor: isHigh
                    ? 'var(--sk-red-bg)'
                    : isSafe
                    ? 'var(--sk-green-bg)'
                    : 'var(--sk-amber-bg)',
                  borderBottom: `2px ${isHigh ? 'solid' : isSafe ? 'dotted' : 'dashed'} ${
                    isHigh
                      ? 'var(--sk-red)'
                      : isSafe
                      ? 'var(--sk-green)'
                      : 'var(--sk-amber)'
                  }`,
                  color: 'var(--sk-text-strong)',
                }}
              >
                {text.slice(hs, he)}
                {decisionObj && (
                  <span
                    className="ml-1.5 inline-block px-1.5 py-0 rounded text-[10px] font-semibold align-middle"
                    style={{
                      backgroundColor:
                        decisionObj.tone === 'green'
                          ? 'var(--sk-green)'
                          : decisionObj.tone === 'amber'
                          ? 'var(--sk-amber)'
                          : 'var(--sk-red)',
                      color: '#ffffff',
                    }}
                  >
                    {decisionObj.short}
                  </span>
                )}
              </mark>
            );
            segCursor = he;
          }
        });

        if (segCursor < lineEnd) {
          segments.push(
            <span key="p-end" style={{ color: 'var(--sk-text)' }}>
              {text.slice(segCursor, lineEnd)}
            </span>
          );
        }

        return (
          <div
            key={lineNum}
            data-line-number={lineNum}
            className={`flex items-start gap-3 px-2 py-0.5 rounded-md transition-all ${
              isLineFocused ? 'sk-evidence-pulse' : ''
            } ${isDimmed ? 'sk-spotlight-dim' : ''}`}
            style={isLineFocused ? { backgroundColor: 'var(--sk-hover)' } : undefined}
          >
            <span
              className="w-5 shrink-0 text-right font-mono-tabular text-[11px] select-none pt-1"
              style={{ color: isLineFocused ? 'var(--sk-accent-soft)' : 'var(--sk-dim)' }}
            >
              {lineNum}
            </span>
            <div className="min-w-0 flex-1 whitespace-pre-wrap break-words">
              {lineText.length === 0 ? '\u00A0' : segments}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/**
 * Ultra Sade, Rehberli Sol Panel (%45):
 * - 3 Adımlı Rehber Şerit: 1. Belgeyi Ekle → 2. Riskleri Gör → 3. Ne Yapacağını Seç
 * - 4 Alan Profili Seçici + Seçili profile uygun 3 hızlı örnek hapı
 * - Odak Karartma (Spotlight) anahtarı
 */
export default function LeftPanel({
  text,
  onTextChange,
  domainProfileId = 'contract_rent',
  onChangeDomainProfile,
  activeScenarioId,
  onSelectScenario,
  onScan,
  result,
  viewMode,
  onViewModeChange,
  onHighlightClick,
  focusedEvidence,
  decisionMap = {},
  presentationMode = false,
  spotlightMode = false,
  onToggleSpotlightMode,
}) {
  const fileInputRef = useRef(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isReadingPdf, setIsReadingPdf] = useState(false);
  const [fileNotice, setFileNotice] = useState(null);

  const [imagePreview, setImagePreview] = useState(null);
  const [ocrState, setOcrState] = useState({
    running: false,
    progress: 0,
    statusLabel: '',
    confidence: null,
  });

  const activeProfile = useMemo(() => getDomainProfile(domainProfileId), [domainProfileId]);
  const quickScenarios = useMemo(
    () => getScenariosForProfile(activeProfile.scenarioIds),
    [activeProfile]
  );

  // 3 Adımlı Rehber Akışı: hangi adımda olduğumuzu göster
  const currentStep = useMemo(() => {
    const decisionCount = Object.keys(decisionMap || {}).length;
    if (result && !result.isEmpty && decisionCount > 0) return 3;
    if (result && !result.isEmpty) return 2;
    return 1;
  }, [result, decisionMap]);

  useEffect(() => {
    return () => {
      if (imagePreview?.url) URL.revokeObjectURL(imagePreview.url);
    };
  }, [imagePreview]);

  const clearImagePreview = () => {
    if (imagePreview?.url) URL.revokeObjectURL(imagePreview.url);
    setImagePreview(null);
    setOcrState({ running: false, progress: 0, statusLabel: '', confidence: null });
  };

  const processImageFile = async (imgFile) => {
    if (!imgFile) return;
    if (imagePreview?.url) URL.revokeObjectURL(imagePreview.url);

    const previewUrl = URL.createObjectURL(imgFile);
    setImagePreview({ url: previewUrl, name: imgFile.name || 'Ekran Görüntüsü' });
    setFileNotice(null);
    setOcrState({
      running: true,
      progress: 8,
      statusLabel: 'Görsel okunuyor...',
      confidence: null,
    });

    try {
      const { extractTextFromImage } = await import('../utils/ocrExtractor');
      const res = await extractTextFromImage(imgFile, (progress, statusLabel) => {
        setOcrState((prev) => ({ ...prev, progress, statusLabel }));
      });

      if (res.ok && res.text) {
        setOcrState({
          running: false,
          progress: 100,
          statusLabel: 'Okuma Tamamlandı',
          confidence: res.confidence,
        });
        setFileNotice({
          type: 'info',
          message: `Görseldeki metin okundu (Doğruluk: %${res.confidence}) ve incelendi.`,
        });
        onTextChange(res.text, true);
      } else {
        setOcrState({
          running: false,
          progress: 0,
          statusLabel: '',
          confidence: res.confidence ?? null,
        });
        setFileNotice({
          type: 'warning',
          message:
            res.errorMessage ||
            'Yazı otomatik okunamadı; ilgili satırları yapıştırabilir veya Fotoğraf & Belge sekmesinden kontrastı artırabilirsiniz.',
        });
      }
    } catch {
      setOcrState({ running: false, progress: 0, statusLabel: '', confidence: null });
      setFileNotice({
        type: 'warning',
        message:
          'Yazı otomatik okunamadı; metni yapıştırabilir veya hazır örnekleri kullanabilirsiniz.',
      });
    }
  };

  useEffect(() => {
    const handlePaste = (e) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type && item.type.startsWith('image/')) {
          const blob = item.getAsFile();
          if (blob) {
            e.preventDefault();
            processImageFile(blob);
            return;
          }
        }
      }
    };

    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, []);

  const handleFile = async (file) => {
    if (!file) return;
    const nameLower = (file.name || '').toLowerCase();

    if (file.type?.startsWith('image/') || /\.(png|jpe?g|webp)$/i.test(nameLower)) {
      await processImageFile(file);
      return;
    }

    if (nameLower.endsWith('.pdf') || file.type === 'application/pdf') {
      setIsReadingPdf(true);
      setFileNotice({
        type: 'info',
        message: `"${file.name}" belgesi cihazınızda okunuyor...`,
      });
      try {
        const { extractTextFromPdf } = await import('../utils/pdfExtractor');
        const extracted = await extractTextFromPdf(file);
        if (extracted.ok && extracted.text) {
          setFileNotice({
            type: 'info',
            message: `"${file.name}" (${extracted.pageCount} sayfa) okundu ve incelendi.`,
          });
          onTextChange(extracted.text, true);
        } else {
          setFileNotice({
            type: 'warning',
            message:
              extracted.errorMessage ||
              'PDF içindeki yazı okunamadı; metni kopyalayıp yapıştırabilirsiniz.',
          });
        }
      } catch {
        setFileNotice({
          type: 'warning',
          message: 'PDF dosyası okunamadı. Metni yapıştırabilir veya hazır örnek seçebilirsiniz.',
        });
      } finally {
        setIsReadingPdf(false);
      }
      return;
    }

    if (!nameLower.endsWith('.txt') && file.type !== 'text/plain') {
      setFileNotice({
        type: 'warning',
        message: 'Desteklenen dosyalar: .txt, .pdf, .png, .jpg, .jpeg, .webp.',
      });
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      const content = String(e.target?.result || '');
      setFileNotice({
        type: 'info',
        message: `"${file.name}" yüklendi ve incelendi.`,
      });
      onTextChange(content, true);
    };
    reader.readAsText(file, 'UTF-8');
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    const files = e.dataTransfer?.files;
    if (files && files.length > 1) {
      onViewModeChange('ocr');
      setFileNotice({
        type: 'info',
        message: 'Birden fazla belge için Fotoğraf & Belge sekmesi açıldı.',
      });
      return;
    }
    handleFile(files?.[0]);
  };

  const riskBadgeCount = result && !result.isEmpty ? result.redCount + result.yellowCount : 0;

  return (
    <section
      className="w-full lg:w-[45%] lg:min-w-[390px] lg:h-full flex flex-col border-b lg:border-b-0 lg:border-r sk-panel-pad gap-3 lg:overflow-hidden"
      style={{
        backgroundColor: 'var(--sk-bg)',
        borderColor: 'var(--sk-border)',
      }}
    >
      {/* Alan Profili Seçici — Kutu yerine sade alt çizgili sekme şeridi */}
      {!presentationMode && (
        <div
          className="shrink-0 flex items-center gap-5 border-b overflow-x-auto"
          style={{ borderColor: 'var(--sk-border)' }}
        >
          {DOMAIN_PROFILES.map((prof) => {
            const isSelected = prof.id === domainProfileId;
            return (
              <button
                key={prof.id}
                type="button"
                onClick={() => onChangeDomainProfile?.(prof.id)}
                title={prof.description}
                aria-pressed={isSelected}
                className="pb-2 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 border-b-2 -mb-px"
                style={{
                  borderColor: isSelected ? 'var(--sk-text-strong)' : 'transparent',
                  color: isSelected ? 'var(--sk-text-strong)' : 'var(--sk-muted)',
                }}
              >
                {prof.shortLabel}
              </button>
            );
          })}
        </div>
      )}

      {/* Seçili Profile Uygun Dokunması Kolay Tek Satır Örnek Butonları */}
      <div className="shrink-0 flex items-center gap-1.5 overflow-x-auto pb-0.5">
        <span className="text-[11.5px] font-medium shrink-0 mr-0.5" style={{ color: 'var(--sk-dim)' }}>
          Örnekler:
        </span>
        {quickScenarios.map((sc) => {
          const isActive = activeScenarioId === sc.id;
          return (
            <button
              key={sc.id}
              type="button"
              onClick={() => {
                setFileNotice(null);
                onSelectScenario(sc);
              }}
              className="px-3 py-1 rounded-full text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap shrink-0"
              style={{
                backgroundColor: isActive ? 'var(--sk-hover)' : 'var(--sk-surface)',
                borderColor: isActive ? 'var(--sk-border-strong)' : 'var(--sk-border)',
                color: isActive ? 'var(--sk-text-strong)' : 'var(--sk-text)',
              }}
            >
              {sc.shortLabel}
            </button>
          );
        })}
      </div>

      {/* Ekran Görüntüsü Önizleme Kartı */}
      {imagePreview && (
        <div
          className="shrink-0 rounded-xl p-2.5 flex items-center gap-3 animate-slide-down"
          style={{ backgroundColor: 'var(--sk-surface)' }}
        >
          <img
            src={imagePreview.url}
            alt="Yüklenen ekran görüntüsü"
            className="w-10 h-10 rounded-lg object-cover shrink-0"
            style={{ backgroundColor: 'var(--sk-bg)' }}
          />
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <ImageIcon className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--sk-accent-soft)' }} />
                <span className="text-xs font-medium truncate" style={{ color: 'var(--sk-text-strong)' }}>
                  {imagePreview.name}
                </span>
              </div>
              {ocrState.confidence !== null && !ocrState.running && (
                <span
                  className="text-[10px] font-mono-tabular px-1.5 py-0.5 rounded shrink-0"
                  style={{ backgroundColor: 'var(--sk-green-bg)', color: 'var(--sk-green)' }}
                >
                  %{ocrState.confidence}
                </span>
              )}
            </div>

            {ocrState.running ? (
              <div className="w-full h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--sk-bg)' }}>
                <div
                  className="h-full transition-all duration-200"
                  style={{ width: `${ocrState.progress}%`, backgroundColor: 'var(--sk-accent)' }}
                />
              </div>
            ) : (
              <p className="text-[11px] truncate" style={{ color: 'var(--sk-muted)' }}>
                Görsel hazır · Işık/kontrast ayarı için Fotoğraf & Belge sekmesine geçin
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={clearImagePreview}
            title="Görseli kaldır"
            className="p-1 rounded-md sk-btn-ghost border-transparent cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* 3 Sekmeli Sade Belge Alanı */}
      <div className="flex-1 min-h-[250px] lg:min-h-0 flex flex-col sk-surface overflow-hidden">
        <div
          className="shrink-0 px-3 py-2 border-b flex items-center justify-between gap-2"
          style={{ backgroundColor: 'var(--sk-surface-2)', borderColor: 'var(--sk-border)' }}
        >
          <div className="inline-flex items-center gap-1 min-w-0">
            <button
              type="button"
              onClick={() => onViewModeChange('edit')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer transition-colors whitespace-nowrap"
              style={{
                backgroundColor: viewMode === 'edit' ? 'var(--sk-hover)' : 'transparent',
                color: viewMode === 'edit' ? 'var(--sk-text-strong)' : 'var(--sk-muted)',
              }}
            >
              <Edit3 className="w-3.5 h-3.5 shrink-0" />
              Metin
            </button>

            <button
              type="button"
              onClick={() => onViewModeChange('preview')}
              disabled={!result || result.isEmpty}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
              style={{
                backgroundColor: viewMode === 'preview' ? 'var(--sk-hover)' : 'transparent',
                color: viewMode === 'preview' ? 'var(--sk-text-strong)' : 'var(--sk-muted)',
              }}
            >
              <Highlighter className="w-3.5 h-3.5 shrink-0" />
              İşaretli
              {result && !result.isEmpty && (
                <span
                  className="ml-0.5 px-1.5 py-0.2 rounded-full text-[10px] font-mono-tabular"
                  style={{
                    backgroundColor: riskBadgeCount > 0 ? 'var(--sk-red-bg)' : 'var(--sk-green-bg)',
                    color: riskBadgeCount > 0 ? 'var(--sk-red)' : 'var(--sk-green)',
                  }}
                >
                  {riskBadgeCount}
                </span>
              )}
            </button>

            {!presentationMode && (
              <button
                type="button"
                onClick={() => onViewModeChange('ocr')}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer transition-colors whitespace-nowrap"
                style={{
                  backgroundColor: viewMode === 'ocr' ? 'var(--sk-hover)' : 'transparent',
                  color: viewMode === 'ocr' ? 'var(--sk-text-strong)' : 'var(--sk-muted)',
                }}
              >
                <Layers className="w-3.5 h-3.5 shrink-0" />
                Belge / Foto
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {viewMode === 'preview' && result && !result.isEmpty && (
              <button
                type="button"
                onClick={onToggleSpotlightMode}
                aria-pressed={spotlightMode}
                title="Odak Karartma: yalnızca riskli veya seçili satırları parlak tutar"
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium border cursor-pointer transition-colors"
                style={{
                  backgroundColor: spotlightMode ? 'var(--sk-hover)' : 'transparent',
                  borderColor: spotlightMode ? 'var(--sk-accent-soft)' : 'var(--sk-border)',
                  color: spotlightMode ? 'var(--sk-text-strong)' : 'var(--sk-muted)',
                }}
              >
                <Focus className="w-3 h-3" />
                <span>Odak</span>
              </button>
            )}

            <span className="text-[11px] font-mono-tabular" style={{ color: 'var(--sk-dim)' }}>
              {text.length.toLocaleString('tr-TR')} harf
            </span>
          </div>
        </div>

        <div className="flex-1 min-h-0 relative">
          {viewMode === 'ocr' && !presentationMode ? (
            <MultiFileOcrPanel onCombinedTextReady={(combined) => onTextChange(combined, true)} />
          ) : viewMode === 'preview' && result && !result.isEmpty ? (
            <div className="h-full overflow-y-auto px-3.5 pt-3.5 pb-14">
              <HighlightedPreview
                text={text}
                highlights={result.highlights}
                focusedEvidence={focusedEvidence}
                onHighlightClick={onHighlightClick}
                decisionMap={decisionMap}
                spotlightMode={spotlightMode}
              />
            </div>
          ) : (
            <textarea
              value={text}
              onChange={(e) => {
                setFileNotice(null);
                onTextChange(e.target.value, false);
              }}
              placeholder="Sözleşme, fatura, iş teklifi veya izin metnini buraya yapıştırın... (Ekran görüntüsü için Ctrl+V yapabilirsiniz)"
              spellCheck={false}
              className="w-full h-full resize-none bg-transparent p-4 text-[14.5px] leading-7 focus:outline-none"
              style={{ color: 'var(--sk-text)' }}
            />
          )}
        </div>
      </div>

      {/* İnce Dosya Yükleme Şeridi + Büyük ve Net Ana Buton */}
      <div className="shrink-0 space-y-2">
        {!presentationMode && (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            className="px-3 py-2 rounded-lg border border-dashed transition-colors cursor-pointer flex items-center justify-between gap-2"
            style={{
              borderColor: isDragging ? 'var(--sk-accent)' : 'var(--sk-border)',
              backgroundColor: isDragging ? 'var(--sk-hover)' : 'var(--sk-surface)',
            }}
          >
            <div className="flex items-center gap-2 min-w-0">
              <Upload className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--sk-muted)' }} />
              <span className="text-xs truncate" style={{ color: 'var(--sk-text)' }}>
                {isReadingPdf
                  ? 'PDF belgesi okunuyor...'
                  : ocrState.running
                  ? 'Fotoğraftaki yazı okunuyor...'
                  : 'Dosya ekleyin (.pdf, .txt, fotoğraf) veya Ctrl+V yapın'}
              </span>
            </div>
            <span
              className="shrink-0 text-xs font-medium px-2 py-0.5 rounded"
              style={{ color: 'var(--sk-text-strong)' }}
            >
              Dosya Seç
            </span>
            <input
              ref={fileInputRef}
              type="file"
              accept=".txt,.pdf,.png,.jpg,.jpeg,.webp,text/plain,application/pdf,image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => {
                handleFile(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
          </div>
        )}

        {fileNotice && (
          <div
            className="px-3 py-1.5 rounded-lg text-xs flex items-center gap-2 animate-slide-down"
            style={{
              backgroundColor:
                fileNotice.type === 'warning' ? 'var(--sk-amber-bg)' : 'var(--sk-green-bg)',
              color: fileNotice.type === 'warning' ? 'var(--sk-amber)' : 'var(--sk-green)',
            }}
          >
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{fileNotice.message}</span>
          </div>
        )}

        <button
          type="button"
          onClick={onScan}
          disabled={text.trim().length < 15}
          className="w-full py-2.5 px-4 font-medium text-sm flex items-center justify-center gap-2 sk-btn-primary cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <ScanSearch className="w-4 h-4" strokeWidth={2} />
          Metni İncele
        </button>
      </div>
    </section>
  );
}
