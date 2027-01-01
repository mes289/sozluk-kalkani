import { useRef, useState } from 'react';
import {
  X,
  Moon,
  Sun,
  Palette,
  RotateCcw,
  Download,
  Upload,
  Check,
  Sparkles,
} from 'lucide-react';
import {
  ACCENT_PALETTES,
  DEFAULT_THEME,
  FONT_FAMILIES,
  THEME_PRESETS,
  exportThemeJson,
  importThemeJson,
  switchThemeMode,
} from '../utils/themeEngine';

/**
 * Tam Özelleştirilebilir Tema Çekmecesi (ThemeCustomizer)
 * - Siyah / Beyaz ana tema geçişi
 * - Hazır profiller (Gece Kalkanı, Kağıt Okuyucu, Yüksek Kontrast, Zümrüt Odak)
 * - Vurgu, arka plan, kart/yüzey, ikincil panel ve metin tonları
 * - Kenarlık yuvarlaklığı, kalınlığı, yoğunluk (compact/comfortable)
 * - Yazı tipi ailesi ve boyut ölçeği (%90-%125)
 * - JSON içe/dışa aktarma + Kaydet / Sıfırla
 */
export default function ThemeCustomizer({ isOpen, onClose, theme, onChangeTheme }) {
  const fileInputRef = useRef(null);
  const [notice, setNotice] = useState(null);

  if (!isOpen) return null;

  const updateField = (patch) => {
    setNotice(null);
    onChangeTheme({ ...theme, id: 'custom', ...patch });
  };

  const handleExport = () => {
    const json = exportThemeJson(theme);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lexdetectors-tema-${theme.mode}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setNotice({ type: 'ok', text: 'Tema JSON dosyası indirildi.' });
  };

  const handleImportFile = (file) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      const res = importThemeJson(String(e.target?.result || ''));
      if (res.ok) {
        onChangeTheme(res.theme);
        setNotice({ type: 'ok', text: 'Tema başarıyla içe aktarıldı ve uygulandı.' });
      } else {
        setNotice({ type: 'err', text: res.error });
      }
    };
    reader.readAsText(file, 'UTF-8');
  };

  const handleReset = () => {
    onChangeTheme({ ...DEFAULT_THEME });
    setNotice({ type: 'ok', text: 'Varsayılan Gece Kalkanı temasına sıfırlandı.' });
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-[2px]">
      <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />
      <aside
        aria-label="Tema Özelleştirme Paneli"
        className="relative z-10 w-full max-w-md h-full flex flex-col border-l shadow-2xl overflow-hidden animate-slide-down"
        style={{
          backgroundColor: 'var(--sk-surface)',
          borderColor: 'var(--sk-border)',
          color: 'var(--sk-text)',
        }}
      >
        {/* Başlık */}
        <div
          className="shrink-0 px-5 py-4 border-b flex items-center justify-between gap-3"
          style={{ backgroundColor: 'var(--sk-surface-2)', borderColor: 'var(--sk-border)' }}
        >
          <div className="flex items-center gap-2.5">
            <Palette className="w-4 h-4" style={{ color: 'var(--sk-accent-soft)' }} />
            <div>
              <h2 className="text-sm font-semibold" style={{ color: 'var(--sk-text-strong)' }}>
                Tema & Görünüm Özelleştir
              </h2>
              <p className="text-[11px]" style={{ color: 'var(--sk-muted)' }}>
                Tüm tercihler tarayıcınızda yerel olarak saklanır
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tema panelini kapat"
            className="p-1.5 rounded-lg sk-btn-ghost cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Kaydırılabilir İçerik */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* 1. Ana Tema Modu: Siyah / Beyaz */}
          <section className="space-y-2">
            <span
              className="text-[11px] font-semibold uppercase tracking-wider"
              style={{ color: 'var(--sk-muted)' }}
            >
              Ana Tema Modu
            </span>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => onChangeTheme(switchThemeMode(theme, 'dark'))}
                className="px-3.5 py-2.5 rounded-lg border flex items-center justify-center gap-2 text-xs font-medium transition-colors cursor-pointer"
                style={{
                  backgroundColor: theme.mode === 'dark' ? 'var(--sk-hover)' : 'var(--sk-bg)',
                  borderColor:
                    theme.mode === 'dark' ? 'var(--sk-accent-soft)' : 'var(--sk-border)',
                  color: 'var(--sk-text-strong)',
                }}
              >
                <Moon className="w-3.5 h-3.5" />
                Siyah (Koyu Mod)
              </button>
              <button
                type="button"
                onClick={() => onChangeTheme(switchThemeMode(theme, 'light'))}
                className="px-3.5 py-2.5 rounded-lg border flex items-center justify-center gap-2 text-xs font-medium transition-colors cursor-pointer"
                style={{
                  backgroundColor: theme.mode === 'light' ? 'var(--sk-hover)' : 'var(--sk-bg)',
                  borderColor:
                    theme.mode === 'light' ? 'var(--sk-accent-soft)' : 'var(--sk-border)',
                  color: 'var(--sk-text-strong)',
                }}
              >
                <Sun className="w-3.5 h-3.5" />
                Beyaz (Açık Mod)
              </button>
            </div>
          </section>

          {/* 2. Hazır Profiller */}
          <section className="space-y-2">
            <span
              className="text-[11px] font-semibold uppercase tracking-wider flex items-center gap-1.5"
              style={{ color: 'var(--sk-muted)' }}
            >
              <Sparkles className="w-3.5 h-3.5" />
              Hazır Profiller
            </span>
            <div className="grid grid-cols-2 gap-2">
              {Object.values(THEME_PRESETS).map((preset) => {
                const isSelected = theme.id === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      setNotice(null);
                      onChangeTheme({ ...preset });
                    }}
                    className="p-2.5 rounded-lg border text-left transition-colors cursor-pointer space-y-1"
                    style={{
                      backgroundColor: 'var(--sk-bg)',
                      borderColor: isSelected ? 'var(--sk-accent-soft)' : 'var(--sk-border)',
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="text-xs font-semibold truncate"
                        style={{ color: 'var(--sk-text-strong)' }}
                      >
                        {preset.name}
                      </span>
                      <span className="flex items-center gap-1 shrink-0">
                        <span
                          className="w-3 h-3 rounded-full border border-white/20"
                          style={{ backgroundColor: preset.bg }}
                        />
                        <span
                          className="w-3 h-3 rounded-full border border-white/20"
                          style={{ backgroundColor: preset.accent }}
                        />
                      </span>
                    </div>
                    <p className="text-[11px] truncate" style={{ color: 'var(--sk-muted)' }}>
                      {preset.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 3. Vurgu Rengi (Accent) */}
          <section className="space-y-2">
            <div className="flex items-center justify-between">
              <span
                className="text-[11px] font-semibold uppercase tracking-wider"
                style={{ color: 'var(--sk-muted)' }}
              >
                Vurgu Rengi (Accent)
              </span>
              <span className="text-[11px] font-mono-tabular" style={{ color: 'var(--sk-dim)' }}>
                {theme.accent}
              </span>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              {ACCENT_PALETTES.map((pal) => {
                const active = theme.accent.toLowerCase() === pal.value.toLowerCase();
                return (
                  <button
                    key={pal.id}
                    type="button"
                    title={pal.label}
                    onClick={() => updateField({ accent: pal.value, accentSoft: pal.soft })}
                    className="w-8 h-8 rounded-full border-2 flex items-center justify-center transition-transform hover:scale-105 cursor-pointer"
                    style={{
                      backgroundColor: pal.value,
                      borderColor: active ? 'var(--sk-text-strong)' : 'transparent',
                    }}
                  >
                    {active && <Check className="w-3.5 h-3.5 text-white" />}
                  </button>
                );
              })}

              <label
                title="Özel vurgu rengi seç"
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs cursor-pointer"
                style={{ borderColor: 'var(--sk-border)', backgroundColor: 'var(--sk-bg)' }}
              >
                <input
                  type="color"
                  value={theme.accent}
                  onChange={(e) =>
                    updateField({ accent: e.target.value, accentSoft: e.target.value })
                  }
                  className="w-4 h-4 bg-transparent border-0 cursor-pointer"
                />
                <span className="text-[11px]">Özel</span>
              </label>
            </div>
          </section>

          {/* 4. İnce Ton Ayarları */}
          <section className="space-y-2">
            <span
              className="text-[11px] font-semibold uppercase tracking-wider"
              style={{ color: 'var(--sk-muted)' }}
            >
              Yüzey & Metin İnce Ayarı
            </span>
            <div className="grid grid-cols-2 gap-2">
              {[
                { key: 'bg', label: 'Arka Plan' },
                { key: 'surface', label: 'Kart / Yüzey' },
                { key: 'surfaceSecondary', label: 'İkincil Panel' },
                { key: 'text', label: 'Ana Metin' },
              ].map((item) => (
                <label
                  key={item.key}
                  className="px-3 py-2 rounded-lg border flex items-center justify-between gap-2 cursor-pointer"
                  style={{ borderColor: 'var(--sk-border)', backgroundColor: 'var(--sk-bg)' }}
                >
                  <span className="text-xs" style={{ color: 'var(--sk-text)' }}>
                    {item.label}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span
                      className="text-[10px] font-mono-tabular"
                      style={{ color: 'var(--sk-dim)' }}
                    >
                      {theme[item.key]}
                    </span>
                    <input
                      type="color"
                      value={theme[item.key]}
                      onChange={(e) => updateField({ [item.key]: e.target.value })}
                      className="w-5 h-5 rounded border-0 bg-transparent cursor-pointer"
                    />
                  </div>
                </label>
              ))}
            </div>
          </section>

          {/* 5. Yuvarlaklık, Kenarlık Kalınlığı, Yoğunluk */}
          <section className="space-y-3">
            <div className="space-y-1.5">
              <span
                className="text-[11px] font-semibold uppercase tracking-wider"
                style={{ color: 'var(--sk-muted)' }}
              >
                Kenarlık Yuvarlaklığı (Radius)
              </span>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: 'sm', label: 'Keskin' },
                  { id: 'md', label: 'Dengeli' },
                  { id: 'lg', label: 'Yumuşak' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => updateField({ radius: opt.id })}
                    className="py-1.5 rounded-lg border text-xs font-medium cursor-pointer"
                    style={{
                      backgroundColor: theme.radius === opt.id ? 'var(--sk-hover)' : 'var(--sk-bg)',
                      borderColor:
                        theme.radius === opt.id ? 'var(--sk-accent-soft)' : 'var(--sk-border)',
                      color: 'var(--sk-text-strong)',
                    }}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <span
                  className="text-[11px] font-semibold uppercase tracking-wider"
                  style={{ color: 'var(--sk-muted)' }}
                >
                  Kenarlık Kalınlığı
                </span>
                <div className="grid grid-cols-3 gap-1">
                  {['1px', '1.5px', '2px'].map((bw) => (
                    <button
                      key={bw}
                      type="button"
                      onClick={() => updateField({ borderWidth: bw })}
                      className="py-1.5 rounded-md border text-[11px] font-mono-tabular cursor-pointer"
                      style={{
                        backgroundColor:
                          theme.borderWidth === bw ? 'var(--sk-hover)' : 'var(--sk-bg)',
                        borderColor:
                          theme.borderWidth === bw ? 'var(--sk-accent-soft)' : 'var(--sk-border)',
                      }}
                    >
                      {bw}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <span
                  className="text-[11px] font-semibold uppercase tracking-wider"
                  style={{ color: 'var(--sk-muted)' }}
                >
                  Boşluk Yoğunluğu
                </span>
                <div className="grid grid-cols-2 gap-1">
                  {[
                    { id: 'compact', label: 'Kompakt' },
                    { id: 'comfortable', label: 'Ferah' },
                  ].map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => updateField({ density: d.id })}
                      className="py-1.5 rounded-md border text-[11px] font-medium cursor-pointer"
                      style={{
                        backgroundColor:
                          theme.density === d.id ? 'var(--sk-hover)' : 'var(--sk-bg)',
                        borderColor:
                          theme.density === d.id ? 'var(--sk-accent-soft)' : 'var(--sk-border)',
                      }}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </section>

          {/* 6. Yazı Tipi & Boyut Ölçeği */}
          <section className="space-y-3">
            <div className="space-y-1.5">
              <span
                className="text-[11px] font-semibold uppercase tracking-wider"
                style={{ color: 'var(--sk-muted)' }}
              >
                Yazı Tipi Ailesi
              </span>
              <div className="grid grid-cols-2 gap-2">
                {FONT_FAMILIES.map((ff) => (
                  <button
                    key={ff.id}
                    type="button"
                    onClick={() => updateField({ fontFamily: ff.id })}
                    className="px-3 py-2 rounded-lg border text-xs text-left cursor-pointer"
                    style={{
                      fontFamily: ff.stack,
                      backgroundColor:
                        theme.fontFamily === ff.id ? 'var(--sk-hover)' : 'var(--sk-bg)',
                      borderColor:
                        theme.fontFamily === ff.id ? 'var(--sk-accent-soft)' : 'var(--sk-border)',
                    }}
                  >
                    {ff.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span
                  className="text-[11px] font-semibold uppercase tracking-wider"
                  style={{ color: 'var(--sk-muted)' }}
                >
                  Yazı Boyutu Ölçeği
                </span>
                <span className="font-mono-tabular font-semibold">%{theme.fontScale}</span>
              </div>
              <input
                type="range"
                min={90}
                max={125}
                step={5}
                value={theme.fontScale}
                onChange={(e) => updateField({ fontScale: Number(e.target.value) })}
                className="w-full accent-current cursor-pointer"
                style={{ color: 'var(--sk-accent)' }}
              />
              <div
                className="flex justify-between text-[10px] font-mono-tabular"
                style={{ color: 'var(--sk-dim)' }}
              >
                <span>%90</span>
                <span>%100</span>
                <span>%110</span>
                <span>%125</span>
              </div>
            </div>

            {/* Disleksi Dostu Okuma Aralığı */}
            <label
              className="p-3 rounded-lg border flex items-center justify-between gap-3 cursor-pointer"
              style={{ borderColor: 'var(--sk-border)', backgroundColor: 'var(--sk-bg)' }}
            >
              <div>
                <div className="text-xs font-medium" style={{ color: 'var(--sk-text-strong)' }}>
                  Disleksi Dostu Satır & Harf Aralığı
                </div>
                <div className="text-[11px]" style={{ color: 'var(--sk-muted)' }}>
                  Harf, kelime ve satır aralıklarını belirgin biçimde ferahlatır
                </div>
              </div>
              <input
                type="checkbox"
                checked={Boolean(theme.dyslexiaFriendly)}
                onChange={(e) => updateField({ dyslexiaFriendly: e.target.checked })}
                className="w-4 h-4 cursor-pointer"
              />
            </label>
          </section>

          {notice && (
            <div
              className="px-3 py-2 rounded-lg border text-xs"
              style={{
                backgroundColor: notice.type === 'ok' ? 'var(--sk-green-bg)' : 'var(--sk-red-bg)',
                borderColor:
                  notice.type === 'ok' ? 'var(--sk-green-border)' : 'var(--sk-red-border)',
                color: notice.type === 'ok' ? 'var(--sk-green)' : 'var(--sk-red)',
              }}
            >
              {notice.text}
            </div>
          )}
        </div>

        {/* Alt Aksiyon Çubuğu: JSON İçe/Dışa Aktar + Sıfırla */}
        <div
          className="shrink-0 px-5 py-3.5 border-t flex items-center justify-between gap-2 flex-wrap"
          style={{ backgroundColor: 'var(--sk-surface-2)', borderColor: 'var(--sk-border)' }}
        >
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExport}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium sk-btn-ghost cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              JSON Dışa Aktar
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium sk-btn-ghost cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              İçe Aktar
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => {
                handleImportFile(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
          </div>

          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium sk-btn-ghost cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Sıfırla
          </button>
        </div>
      </aside>
    </div>
  );
}
