import {
  RotateCcw,
  Moon,
  Sun,
  Palette,
  Archive,
  GitCompare,
  Presentation,
  Search,
} from 'lucide-react';
import Logo from './Logo';

/**
 * Sade, Ferah ve Jargonsuz Üst Bar
 * - Yeni geometrik SVG logo
 * - Hızlı Ctrl+K Komut Paleti, Sunum Modu, Karşılaştırma, Siyah/Beyaz, Tema, Kasa, Temizle
 */
export default function Header({
  onGoHome,
  onClear,
  themeMode,
  onToggleThemeMode,
  onOpenThemeDrawer,
  onOpenVaultDrawer,
  onOpenCommandPalette,
  vaultCount,
  redLineCount,
  compareMode,
  onToggleCompareMode,
  presentationMode,
  onTogglePresentationMode,
}) {
  return (
    <header
      className="shrink-0 h-15 px-4 lg:px-5 border-b flex items-center justify-between gap-3 overflow-hidden"
      style={{
        backgroundColor: 'var(--sk-surface-2)',
        borderColor: 'var(--sk-border)',
      }}
    >
      {/* Sol: Erişilebilir Ana Menü Butonu (Marka & Sade Alt Satır) */}
      <div className="flex items-center min-w-0 flex-1">
        <button
          type="button"
          onClick={onGoHome || onClear}
          title="Ana ekrana dön (kayıtlı kasa verileriniz korunur)"
          aria-label="LexDetectors ana ekrana dön"
          className="group flex items-center gap-3 min-w-0 rounded-md px-1.5 py-1 -ml-1.5 text-left transition-colors cursor-pointer hover:bg-[var(--sk-hover)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sk-accent-soft)] focus-visible:ring-offset-1 focus-visible:ring-offset-[var(--sk-surface-2)]"
        >
          <Logo className="w-8 h-8 shrink-0" />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1
                className="text-[15.5px] font-semibold tracking-tight leading-none truncate"
                style={{ color: 'var(--sk-text-strong)' }}
              >
                LexDetectors
              </h1>
              {presentationMode && (
                <span
                  className="text-[11px] font-medium shrink-0"
                  style={{ color: 'var(--sk-green)' }}
                >
                  · Sunum
                </span>
              )}
            </div>
            <p className="text-[11.5px] truncate mt-0.5" style={{ color: 'var(--sk-muted)' }}>
              Sözleşme, fatura ve izin metinlerinde ön kontrol
            </p>
          </div>
        </button>
      </div>

      {/* Sağ: Sade ve Sakin Kontroller */}
      <div className="flex items-center gap-1 shrink-0">
        {!presentationMode && (
          <button
            type="button"
            onClick={onOpenCommandPalette}
            title="Hızlı arama (Ctrl+K)"
            aria-label="Hızlı arama"
            className="p-2 rounded-md text-xs cursor-pointer transition-colors hover:bg-[var(--sk-hover)]"
            style={{ color: 'var(--sk-muted)' }}
          >
            <Search className="w-4 h-4 shrink-0" />
          </button>
        )}

        {/* Sunum Modu Anahtarı */}
        <button
          type="button"
          onClick={onTogglePresentationMode}
          aria-pressed={presentationMode}
          title="Sade görünüm: ikincil düğmeleri gizler"
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium cursor-pointer whitespace-nowrap transition-colors hover:bg-[var(--sk-hover)]"
          style={{
            color: presentationMode ? 'var(--sk-green)' : 'var(--sk-muted)',
          }}
        >
          <Presentation className="w-3.5 h-3.5 shrink-0" />
          <span className="hidden sm:inline">
            {presentationMode ? 'Sunumu Kapat' : 'Sunum'}
          </span>
        </button>

        {!presentationMode && (
          <button
            type="button"
            onClick={onToggleCompareMode}
            aria-pressed={compareMode}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium cursor-pointer whitespace-nowrap transition-colors hover:bg-[var(--sk-hover)]"
            style={{
              color: compareMode ? 'var(--sk-text-strong)' : 'var(--sk-muted)',
              backgroundColor: compareMode ? 'var(--sk-hover)' : 'transparent',
            }}
          >
            <GitCompare className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden md:inline">
              {compareMode ? 'İncelemeye Dön' : 'Karşılaştır'}
            </span>
          </button>
        )}

        <div className="h-4 w-px mx-1" style={{ backgroundColor: 'var(--sk-border)' }} />

        {/* Hızlı Siyah / Beyaz Geçişi */}
        <button
          type="button"
          onClick={onToggleThemeMode}
          title={themeMode === 'dark' ? 'Açık (Beyaz) Görünüme Geç' : 'Koyu (Siyah) Görünüme Geç'}
          aria-label={themeMode === 'dark' ? 'Açık görünüme geç' : 'Koyu görünüme geç'}
          className="p-2 rounded-md cursor-pointer transition-colors hover:bg-[var(--sk-hover)]"
          style={{ color: 'var(--sk-muted)' }}
        >
          {themeMode === 'dark' ? (
            <Sun className="w-4 h-4" />
          ) : (
            <Moon className="w-4 h-4" />
          )}
        </button>

        {!presentationMode && (
          <>
            <button
              type="button"
              onClick={onOpenThemeDrawer}
              title="Görünüm ve okuma ayarları"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium cursor-pointer whitespace-nowrap transition-colors hover:bg-[var(--sk-hover)]"
              style={{ color: 'var(--sk-muted)' }}
            >
              <Palette className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden lg:inline">Görünüm</span>
            </button>

            <button
              type="button"
              onClick={onOpenVaultDrawer}
              title="Kayıtlı belgeler, kırmızı çizgiler ve yedek"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium cursor-pointer whitespace-nowrap transition-colors hover:bg-[var(--sk-hover)]"
              style={{ color: 'var(--sk-text-strong)' }}
            >
              <Archive className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--sk-muted)' }} />
              <span className="hidden lg:inline">Kasa</span>
              {vaultCount > 0 && (
                <span
                  className="text-[11px] font-mono-tabular"
                  style={{ color: 'var(--sk-muted)' }}
                >
                  ({vaultCount})
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={onClear}
              title="Ekranı temizle"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium cursor-pointer whitespace-nowrap transition-colors hover:bg-[var(--sk-hover)]"
              style={{ color: 'var(--sk-muted)' }}
            >
              <RotateCcw className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Temizle</span>
            </button>
          </>
        )}
      </div>
    </header>
  );
}
