import { Lock, RotateCcw, Copy, Check, Download } from 'lucide-react';
import Logo from './Logo';

/**
 * Üst Başlık Çubuğu — Sakin ghost/outline aksiyonlar, yumuşak kontrast
 */
export default function Header({
  hasResult,
  onClear,
  onCopyReport,
  onDownloadMarkdown,
  reportCopied,
}) {
  return (
    <header className="shrink-0 h-16 px-5 bg-[#11161F] border-b border-[#232C3B] flex items-center justify-between gap-4 overflow-hidden">
      {/* Sol: Marka ve Slogan */}
      <div className="flex items-center gap-3 min-w-0 flex-1">
        <Logo className="w-9 h-9 shrink-0" />
        <div className="min-w-0">
          <div className="flex items-center gap-2 min-w-0">
            <h1 className="text-[15px] font-semibold tracking-tight text-[#E2E8F0] leading-none shrink-0">
              Sözlük<span className="text-[#7AA2C9]">Kalkanı</span>
            </h1>
            <span className="hidden lg:inline-flex items-center px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wider rounded bg-[#151B24] text-[#7E8A9B] border border-[#232C3B] shrink-0">
              MVP
            </span>
          </div>
          <p className="text-xs text-[#7E8A9B] truncate mt-0.5">
            İmza atmadan önce neye onay verdiğini 3 saniyede gör.
          </p>
        </div>
      </div>

      {/* Sağ: Sade Ghost / Outline Aksiyonlar */}
      <div className="flex items-center gap-2 shrink-0">
        <div
          className="hidden xl:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-transparent border border-[#232C3B] text-xs text-[#8B95A5] max-w-[210px]"
          title="Metinler tarayıcında işlenir, dış sunucuya gönderilmez."
        >
          <Lock className="w-3.5 h-3.5 text-[#5FB38B] shrink-0" />
          <span className="truncate">Tarayıcıda Yerel Çalışır</span>
        </div>

        <button
          type="button"
          onClick={onClear}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#A8B3C2] bg-transparent hover:bg-[#1A2230] border border-[#232C3B] hover:border-[#303C50] transition-colors cursor-pointer whitespace-nowrap"
        >
          <RotateCcw className="w-3.5 h-3.5 text-[#7E8A9B] shrink-0" />
          <span>Örnek Temizle</span>
        </button>

        <button
          type="button"
          onClick={onCopyReport}
          disabled={!hasResult}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
            !hasResult
              ? 'bg-transparent text-[#556070] border-[#1E2633] cursor-not-allowed'
              : reportCopied
              ? 'bg-[#5FB38B]/10 text-[#5FB38B] border-[#5FB38B]/30 cursor-pointer'
              : 'bg-transparent hover:bg-[#1A2230] text-[#D6DCE5] border-[#232C3B] hover:border-[#344257] cursor-pointer'
          }`}
        >
          {reportCopied ? (
            <>
              <Check className="w-3.5 h-3.5 text-[#5FB38B] shrink-0" />
              <span>Kopyalandı</span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5 text-[#7AA2C9] shrink-0" />
              <span>Raporu Kopyala</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={onDownloadMarkdown}
          disabled={!hasResult}
          title="Raporu Markdown (.md) dosyası olarak indir"
          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
            !hasResult
              ? 'bg-transparent text-[#556070] border-[#1E2633] cursor-not-allowed'
              : 'bg-transparent hover:bg-[#1A2230] text-[#A8B3C2] hover:text-[#D6DCE5] border-[#232C3B] hover:border-[#344257] cursor-pointer'
          }`}
        >
          <Download className="w-3.5 h-3.5 text-[#7E8A9B] shrink-0" />
          <span className="hidden sm:inline">Markdown İndir</span>
        </button>
      </div>
    </header>
  );
}
