import { useEffect, useRef, useState } from 'react';
import {
  Home,
  Dumbbell,
  Smartphone,
  GraduationCap,
  CreditCard,
  ShoppingBag,
  ShieldCheck,
  Upload,
  ScanSearch,
  Edit3,
  Highlighter,
  GitCompare,
  AlertCircle,
  ChevronDown,
  Image as ImageIcon,
  X,
} from 'lucide-react';
import { PRIMARY_SCENARIOS, EXTRA_SCENARIOS } from '../data/scenarios';
import DiffComparePanel from './DiffComparePanel';

const ICON_MAP = {
  Home,
  Dumbbell,
  Smartphone,
  GraduationCap,
  CreditCard,
  ShoppingBag,
  ShieldCheck,
};

function HighlightedPreview({ text, highlights, onHighlightClick }) {
  if (!text) {
    return (
      <div className="h-full flex items-center justify-center text-sm text-[#6E7889]">
        Önizlenecek sözleşme metni bulunmuyor.
      </div>
    );
  }

  if (!highlights || highlights.length === 0) {
    return (
      <div className="whitespace-pre-wrap text-sm leading-relaxed text-[#B8C2D0]">{text}</div>
    );
  }

  const sorted = [...highlights].sort((a, b) => a.start - b.start);
  const nodes = [];
  let lastIndex = 0;

  sorted.forEach((h, idx) => {
    if (h.start > lastIndex) {
      nodes.push(
        <span key={`plain-${idx}`} className="text-[#B8C2D0]">
          {text.slice(lastIndex, h.start)}
        </span>
      );
    }

    const segmentStart = Math.max(h.start, lastIndex);
    if (h.end > segmentStart) {
      const isHigh = h.severity === 'high';
      const isSafe = h.severity === 'safe';
      nodes.push(
        <mark
          key={`hl-${idx}`}
          role={h.findingId ? 'button' : undefined}
          tabIndex={h.findingId ? 0 : undefined}
          title={h.findingId ? 'Sağ paneldeki ilgili karta git' : undefined}
          onClick={() => h.findingId && onHighlightClick?.(h.findingId)}
          onKeyDown={(e) => {
            if (h.findingId && (e.key === 'Enter' || e.key === ' ')) {
              e.preventDefault();
              onHighlightClick?.(h.findingId);
            }
          }}
          className={`rounded px-1 py-0.5 transition-all ${
            h.findingId ? 'cursor-pointer hover:brightness-125' : ''
          } ${
            isHigh
              ? 'bg-[#E06C75]/10 text-[#E8B4B8] border-b border-[#E06C75]/70'
              : isSafe
              ? 'bg-[#5FB38B]/10 text-[#A8D5BE] border-b border-[#5FB38B]/60'
              : 'bg-[#D6A84F]/10 text-[#E4CFA0] border-b border-[#D6A84F]/70'
          }`}
        >
          {text.slice(segmentStart, h.end)}
        </mark>
      );
      lastIndex = h.end;
    }
  });

  if (lastIndex < text.length) {
    nodes.push(
      <span key="plain-end" className="text-[#B8C2D0]">
        {text.slice(lastIndex)}
      </span>
    );
  }

  return <div className="whitespace-pre-wrap text-sm leading-7">{nodes}</div>;
}

export default function LeftPanel({
  text,
  onTextChange,
  activeScenarioId,
  onSelectScenario,
  onScan,
  result,
  viewMode,
  onViewModeChange,
  onHighlightClick,
}) {
  const fileInputRef = useRef(null);
  const dropdownRef = useRef(null);
  const [isDragging, setIsDragging] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [isReadingPdf, setIsReadingPdf] = useState(false);
  const [fileNotice, setFileNotice] = useState(null);

  const [imagePreview, setImagePreview] = useState(null);
  const [ocrState, setOcrState] = useState({
    running: false,
    progress: 0,
    statusLabel: '',
    confidence: null,
  });

  useEffect(() => {
    const onDocClick = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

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
    setImagePreview({ url: previewUrl, name: imgFile.name || 'Pano Ekran Görüntüsü' });
    setFileNotice(null);
    setOcrState({
      running: true,
      progress: 8,
      statusLabel: 'Görsel analiz için hazırlanıyor...',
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
          statusLabel: 'OCR Tamamlandı',
          confidence: res.confidence,
        });
        setFileNotice({
          type: 'info',
          message: `Ekran görüntüsünden metin çıkarıldı (Güven: %${res.confidence}) ve tarandı.`,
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
            'Metin otomatik okunamadı; ilgili satırları aşağıya yapıştırabilir veya hazır senaryoları kullanabilirsin.',
        });
      }
    } catch {
      setOcrState({ running: false, progress: 0, statusLabel: '', confidence: null });
      setFileNotice({
        type: 'warning',
        message:
          'Metin otomatik okunamadı; ilgili satırları aşağıya yapıştırabilir veya hazır senaryoları kullanabilirsin.',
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
        message: `"${file.name}" PDF metin katmanı tarayıcıda okunuyor...`,
      });
      try {
        const { extractTextFromPdf } = await import('../utils/pdfExtractor');
        const extracted = await extractTextFromPdf(file);
        if (extracted.ok && extracted.text) {
          setFileNotice({
            type: 'info',
            message: `"${file.name}" (${extracted.pageCount} sayfa) yerel olarak okundu ve tarandı.`,
          });
          onTextChange(extracted.text, true);
        } else {
          setFileNotice({
            type: 'warning',
            message:
              extracted.errorMessage ||
              'Tarayıcıda metin katmanı okunamadı, metni yapıştırabilir veya hazır senaryoları kullanabilirsiniz.',
          });
        }
      } catch {
        setFileNotice({
          type: 'warning',
          message:
            'PDF metin katmanı okunamadı. Metni yapıştırabilir veya hazır senaryoları kullanabilirsiniz.',
        });
      } finally {
        setIsReadingPdf(false);
      }
      return;
    }

    if (!nameLower.endsWith('.txt') && file.type !== 'text/plain') {
      setFileNotice({
        type: 'warning',
        message:
          'Desteklenen formatlar: .txt, .pdf, .png, .jpg, .jpeg, .webp. Diğer belgeler için metni yapıştırabilirsiniz.',
      });
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      const content = String(e.target?.result || '');
      setFileNotice({
        type: 'info',
        message: `"${file.name}" yüklendi ve yerel olarak tarandı.`,
      });
      onTextChange(content, true);
    };
    reader.onerror = () => {
      setFileNotice({
        type: 'warning',
        message: 'Dosya okunurken bir hata oluştu. Metni doğrudan yapıştırabilirsiniz.',
      });
    };
    reader.readAsText(file, 'UTF-8');
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer?.files?.[0];
    handleFile(file);
  };

  const riskBadgeCount = result && !result.isEmpty ? result.redCount + result.yellowCount : 0;
  const activeExtraScenario = EXTRA_SCENARIOS.find((s) => s.id === activeScenarioId);

  return (
    <section className="w-[45%] min-w-[380px] h-full flex flex-col border-r border-[#232C3B] bg-[#0E1117] p-5 gap-4 overflow-hidden">
      {/* Üst Senaryo Şeridi */}
      <div className="shrink-0 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-medium uppercase tracking-wider text-[#7E8A9B] truncate">
            Hazır Demo Senaryoları
          </span>

          <div className="relative shrink-0" ref={dropdownRef}>
            <button
              type="button"
              onClick={() => setDropdownOpen((prev) => !prev)}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer ${
                activeExtraScenario
                  ? 'bg-[#1A2332] text-[#D6DCE5] border-[#344660]'
                  : 'bg-transparent hover:bg-[#151B24] text-[#9AA4B2] border-[#232C3B]'
              }`}
            >
              <span>{activeExtraScenario ? activeExtraScenario.shortLabel : 'Diğer Senaryolar'}</span>
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform ${dropdownOpen ? 'rotate-180' : ''}`}
              />
            </button>

            {dropdownOpen && (
              <div className="absolute right-0 top-full mt-1.5 z-40 w-72 rounded-xl bg-[#151B24] border border-[#232C3B] shadow-2xl p-1.5 space-y-1 animate-slide-down">
                {EXTRA_SCENARIOS.map((sc) => {
                  const Icon = ICON_MAP[sc.icon] || ShieldCheck;
                  const isClean = sc.badge === 'Temiz';
                  const isSelected = activeScenarioId === sc.id;
                  return (
                    <button
                      key={sc.id}
                      type="button"
                      onClick={() => {
                        setFileNotice(null);
                        setDropdownOpen(false);
                        onSelectScenario(sc);
                      }}
                      className={`w-full text-left px-2.5 py-2 rounded-lg transition-colors flex items-start gap-2.5 cursor-pointer ${
                        isSelected
                          ? 'bg-[#1D2635] border border-[#324158]'
                          : 'hover:bg-[#1B2230] border border-transparent'
                      }`}
                    >
                      <Icon
                        className={`w-4 h-4 shrink-0 mt-0.5 ${
                          isClean ? 'text-[#5FB38B]' : 'text-[#7AA2C9]'
                        }`}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-medium text-[#D6DCE5] truncate">
                            {sc.label}
                          </span>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-medium shrink-0 ${
                              isClean
                                ? 'bg-[#5FB38B]/10 text-[#5FB38B] border border-[#5FB38B]/20'
                                : 'bg-[#E06C75]/10 text-[#E06C75] border border-[#E06C75]/20'
                            }`}
                          >
                            {sc.badge}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#7E8A9B] truncate mt-0.5">
                          {sc.description}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {PRIMARY_SCENARIOS.map((sc) => {
            const Icon = ICON_MAP[sc.icon] || Home;
            const isActive = activeScenarioId === sc.id;
            return (
              <button
                key={sc.id}
                type="button"
                onClick={() => {
                  setFileNotice(null);
                  onSelectScenario(sc);
                }}
                className={`group text-left px-3 py-2.5 rounded-xl border transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-[#1A2332] border-[#3B5170]'
                    : 'bg-[#151B24] border-[#232C3B] hover:border-[#303C50] hover:bg-[#19202B]'
                }`}
              >
                <div className="flex items-start gap-2">
                  <Icon
                    className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${
                      isActive ? 'text-[#7AA2C9]' : 'text-[#7E8A9B] group-hover:text-[#A8B3C2]'
                    }`}
                  />
                  <span
                    className={`text-xs font-medium leading-snug ${
                      isActive ? 'text-[#E2E8F0]' : 'text-[#C2CBD7]'
                    }`}
                  >
                    {sc.label}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Ekran Görüntüsü Önizleme Kartı */}
      {imagePreview && (
        <div className="shrink-0 rounded-xl bg-[#151B24] border border-[#232C3B] p-3 flex items-center gap-3 animate-slide-down">
          <img
            src={imagePreview.url}
            alt="Yüklenen ekran görüntüsü"
            className="w-11 h-11 rounded-lg object-cover border border-[#232C3B] shrink-0 bg-[#0E1117]"
          />
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <ImageIcon className="w-3.5 h-3.5 text-[#7AA2C9] shrink-0" />
                <span className="text-xs font-medium text-[#D6DCE5] truncate">
                  {imagePreview.name}
                </span>
              </div>
              {ocrState.confidence !== null && !ocrState.running && (
                <span className="text-[10px] font-mono-tabular px-1.5 py-0.5 rounded bg-[#5FB38B]/10 text-[#5FB38B] border border-[#5FB38B]/20 shrink-0">
                  OCR Güven: %{ocrState.confidence}
                </span>
              )}
            </div>

            {ocrState.running ? (
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] text-[#7AA2C9]">
                  <span className="truncate">{ocrState.statusLabel}</span>
                  <span className="font-mono-tabular shrink-0">%{ocrState.progress}</span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-[#0E1117] overflow-hidden">
                  <div
                    className="h-full bg-[#2B6CB0] transition-all duration-200"
                    style={{ width: `${ocrState.progress}%` }}
                  />
                </div>
              </div>
            ) : (
              <p className="text-[11px] text-[#7E8A9B] truncate">
                Ekran görüntüsü önizlemesi aktif • Metni aşağıda düzenleyip tarayabilirsiniz
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={clearImagePreview}
            title="Görsel önizlemesini kaldır"
            className="p-1 rounded-md text-[#7E8A9B] hover:text-[#D6DCE5] hover:bg-[#1E2634] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Metin Alanı + Vurgulu Önizleme + Karşılaştır */}
      <div className="flex-1 min-h-0 flex flex-col rounded-xl bg-[#151B24] border border-[#232C3B] overflow-hidden">
        <div className="shrink-0 px-3.5 py-2 border-b border-[#232C3B] bg-[#121720] flex items-center justify-between gap-2">
          <div className="inline-flex rounded-lg bg-[#0E1117] p-0.5 border border-[#232C3B]">
            <button
              type="button"
              onClick={() => onViewModeChange('edit')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                viewMode === 'edit'
                  ? 'bg-[#1D2533] text-[#E2E8F0]'
                  : 'text-[#7E8A9B] hover:text-[#C2CBD7]'
              }`}
            >
              <Edit3 className="w-3.5 h-3.5" />
              Metin Girişi
            </button>

            <button
              type="button"
              onClick={() => onViewModeChange('preview')}
              disabled={!result || result.isEmpty}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                !result || result.isEmpty
                  ? 'text-[#4C5666] cursor-not-allowed'
                  : viewMode === 'preview'
                  ? 'bg-[#1D2533] text-[#E2E8F0] cursor-pointer'
                  : 'text-[#7E8A9B] hover:text-[#C2CBD7] cursor-pointer'
              }`}
            >
              <Highlighter className="w-3.5 h-3.5" />
              Vurgulu Önizleme
              {result && !result.isEmpty && (
                <span
                  className={`ml-0.5 px-1.5 py-0.2 rounded-full text-[10px] font-mono-tabular ${
                    riskBadgeCount > 0
                      ? 'bg-[#E06C75]/12 text-[#E06C75]'
                      : 'bg-[#5FB38B]/12 text-[#5FB38B]'
                  }`}
                >
                  {riskBadgeCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => onViewModeChange('diff')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                viewMode === 'diff'
                  ? 'bg-[#1D2533] text-[#E2E8F0]'
                  : 'text-[#7E8A9B] hover:text-[#C2CBD7]'
              }`}
            >
              <GitCompare className="w-3.5 h-3.5" />
              Karşılaştır
            </button>
          </div>

          <span className="text-[11px] font-mono-tabular text-[#667285] shrink-0">
            {text.length.toLocaleString('tr-TR')} krk
          </span>
        </div>

        <div className="flex-1 min-h-0 relative">
          {viewMode === 'diff' ? (
            <DiffComparePanel currentText={text} />
          ) : viewMode === 'preview' && result && !result.isEmpty ? (
            <div className="h-full overflow-y-auto p-4">
              <div className="flex items-center gap-4 mb-3 pb-2.5 border-b border-[#232C3B]/80 text-[11px] text-[#7E8A9B] flex-wrap">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-[#E06C75]/25 border border-[#E06C75]/60" />
                  Yüksek Risk
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-[#D6A84F]/25 border border-[#D6A84F]/60" />
                  Dikkat
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-[#5FB38B]/20 border border-[#5FB38B]/50" />
                  Koruyucu
                </span>
              </div>
              <HighlightedPreview
                text={text}
                highlights={result.highlights}
                onHighlightClick={onHighlightClick}
              />
            </div>
          ) : (
            <textarea
              value={text}
              onChange={(e) => {
                setFileNotice(null);
                onTextChange(e.target.value, false);
              }}
              placeholder="Sözleşme metnini yapıştırın veya ekran görüntüsü için Ctrl+V yapın...&#10;&#10;İpucu: Yukarıdaki hazır senaryolardan birini seçebilir veya .txt / .pdf / PNG / JPG dosyasını aşağıya sürükleyebilirsiniz."
              spellCheck={false}
              className="w-full h-full resize-none bg-transparent p-4 text-sm leading-7 text-[#D6DCE5] placeholder:text-[#5F6B7C] focus:outline-none"
            />
          )}
        </div>
      </div>

      {/* Dosya Yükleme & Ana Aksiyon Butonu */}
      <div className="shrink-0 space-y-2.5">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          className={`px-3.5 py-2.5 rounded-xl border border-dashed transition-colors cursor-pointer flex items-center justify-between gap-3 ${
            isDragging
              ? 'border-[#3B82F6]/60 bg-[#2B6CB0]/10'
              : 'border-[#232C3B] bg-[#151B24]/60 hover:border-[#324056] hover:bg-[#151B24]'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <Upload className="w-4 h-4 text-[#7AA2C9] shrink-0" />
            <div className="min-w-0">
              <p className="text-xs font-medium text-[#C2CBD7] truncate">
                {isReadingPdf
                  ? 'PDF metin katmanı yerel olarak okunuyor...'
                  : ocrState.running
                  ? 'Ekran görüntüsü OCR ile okunuyor...'
                  : '.txt, .pdf veya ekran görüntüsü (PNG/JPG/WEBP) yükleyin / Ctrl+V'}
              </p>
              <p className="text-[11px] text-[#6E7889] truncate">
                Metinler ve görseller tarayıcında işlenir, dış sunucuya gönderilmez
              </p>
            </div>
          </div>
          <span className="shrink-0 px-2.5 py-1 rounded-md text-[11px] font-medium bg-transparent text-[#A8B3C2] border border-[#232C3B]">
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

        {fileNotice && (
          <div
            className={`px-3 py-2 rounded-lg border text-xs flex items-start gap-2 animate-slide-down ${
              fileNotice.type === 'warning'
                ? 'bg-[#D6A84F]/10 border-[#D6A84F]/25 text-[#E4CFA0]'
                : 'bg-[#5FB38B]/10 border-[#5FB38B]/25 text-[#A8D5BE]'
            }`}
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{fileNotice.message}</span>
          </div>
        )}

        {/* Sakin Kurumsal Mavi Ana Aksiyon Butonu */}
        <button
          type="button"
          onClick={onScan}
          disabled={text.trim().length < 15}
          className={`w-full py-2.5 px-4 rounded-xl font-medium text-sm flex items-center justify-center gap-2 transition-colors ${
            text.trim().length >= 15
              ? 'bg-[#2B6CB0] hover:bg-[#3B82F6] text-[#F1F5F9] cursor-pointer'
              : 'bg-[#151B24] text-[#556070] border border-[#232C3B] cursor-not-allowed'
          }`}
        >
          <ScanSearch className="w-4 h-4" strokeWidth={2} />
          Sözleşmeyi Tara
        </button>
      </div>
    </section>
  );
}
