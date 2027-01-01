import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  X,
  Sun,
  Moon,
  Presentation,
  Focus,
  Palette,
  Archive,
  GitCompare,
  EyeOff,
  ImageDown,
  FileDown,
  Layers,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { DOMAIN_PROFILES } from '../engine/domainProfiles';
import { ALL_SCENARIOS } from '../data/scenarios';

/**
 * Ctrl+K / Cmd+K Hızlı Komut Paleti
 * Sıfır teknik jargonla tüm araçlara, alan profillerine ve senaryolara tek pencereden erişim.
 */
export default function CommandPalette({
  isOpen,
  onClose,
  themeMode,
  presentationMode,
  spotlightMode,
  redactedSharing,
  hasResult,
  onSelectProfile,
  onSelectScenario,
  onToggleThemeMode,
  onTogglePresentationMode,
  onToggleSpotlightMode,
  onToggleRedactedSharing,
  onToggleCompareMode,
  onOpenThemeDrawer,
  onOpenVaultDrawer,
  onOpenSignShield,
  onDownloadPng,
  onDownloadMarkdown,
}) {
  const inputRef = useRef(null);
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setSelectedIndex(0);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [isOpen]);

  const commands = useMemo(() => {
    const list = [
      {
        id: 'cmd-theme-toggle',
        group: 'Görünüm ve Odak',
        label: themeMode === 'dark' ? 'Açık (Beyaz) Görünüme Geç' : 'Koyu (Siyah) Görünüme Geç',
        icon: themeMode === 'dark' ? Sun : Moon,
        run: onToggleThemeMode,
      },
      {
        id: 'cmd-presentation',
        group: 'Görünüm ve Odak',
        label: presentationMode ? 'Sunum Modunu Kapat' : 'Sunum Modunu Aç (Sade Ekran)',
        icon: Presentation,
        run: onTogglePresentationMode,
      },
      {
        id: 'cmd-spotlight',
        group: 'Görünüm ve Odak',
        label: spotlightMode ? 'Odak Karartmayı Kapat' : 'Odak Karartmayı Aç (Seçili Satıra Odaklan)',
        icon: Focus,
        run: onToggleSpotlightMode,
      },
      {
        id: 'cmd-redacted',
        group: 'Gizlilik ve Paylaşım',
        label: redactedSharing
          ? 'Sansürlü Paylaşımı Kapat'
          : 'Sansürlü Paylaşımı Aç (TCKN, IBAN, Telefon Gizle)',
        icon: EyeOff,
        run: onToggleRedactedSharing,
      },
      {
        id: 'cmd-compare',
        group: 'Araçlar',
        label: 'İki Belgeyi / Teklifi Yan Yana Karşılaştır',
        icon: GitCompare,
        run: onToggleCompareMode,
      },
      {
        id: 'cmd-theme-drawer',
        group: 'Araçlar',
        label: 'Tema, Yazı Boyutu ve Disleksi Ayarlarını Aç',
        icon: Palette,
        run: onOpenThemeDrawer,
      },
      {
        id: 'cmd-vault',
        group: 'Araçlar',
        label: 'Yerel Kasa, Taahhüt Panosu ve Kırmızı Çizgileri Aç',
        icon: Archive,
        run: onOpenVaultDrawer,
      },
    ];

    if (hasResult) {
      list.push(
        {
          id: 'cmd-shield',
          group: 'Dışa Aktarım',
          label: 'İmza Anı 60 Saniye Kalkanı ile Raporu Dışa Aktar',
          icon: ShieldCheck,
          run: onOpenSignShield,
        },
        {
          id: 'cmd-png',
          group: 'Dışa Aktarım',
          label: 'Tek Sayfa PNG Özet Kartı İndir',
          icon: ImageDown,
          run: onDownloadPng,
        },
        {
          id: 'cmd-md',
          group: 'Dışa Aktarım',
          label: 'Detaylı Rapor İndir (.md)',
          icon: FileDown,
          run: onDownloadMarkdown,
        }
      );
    }

    DOMAIN_PROFILES.forEach((p) => {
      list.push({
        id: `prof-${p.id}`,
        group: 'Alan Profili Değiştir',
        label: `Profil: ${p.label} — ${p.description}`,
        icon: Layers,
        run: () => onSelectProfile?.(p.id),
      });
    });

    ALL_SCENARIOS.forEach((sc) => {
      list.push({
        id: `sc-${sc.id}`,
        group: 'Örnek Belge Yükle',
        label: `Örnek: ${sc.label}`,
        icon: Sparkles,
        run: () => onSelectScenario?.(sc),
      });
    });

    return list;
  }, [
    themeMode,
    presentationMode,
    spotlightMode,
    redactedSharing,
    hasResult,
    onSelectProfile,
    onSelectScenario,
    onToggleThemeMode,
    onTogglePresentationMode,
    onToggleSpotlightMode,
    onToggleRedactedSharing,
    onToggleCompareMode,
    onOpenThemeDrawer,
    onOpenVaultDrawer,
    onOpenSignShield,
    onDownloadPng,
    onDownloadMarkdown,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('tr-TR');
    if (!q) return commands;
    return commands.filter(
      (c) =>
        c.label.toLocaleLowerCase('tr-TR').includes(q) ||
        c.group.toLocaleLowerCase('tr-TR').includes(q)
    );
  }, [commands, query]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  if (!isOpen) return null;

  const handleKeyDown = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (filtered.length > 0 ? (prev + 1) % filtered.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) =>
        filtered.length > 0 ? (prev - 1 + filtered.length) % filtered.length : 0
      );
    } else if (e.key === 'Enter' && filtered[selectedIndex]) {
      e.preventDefault();
      filtered[selectedIndex].run?.();
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-16 px-4 bg-black/55 backdrop-blur-[2px]">
      <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Hızlı Komut Paleti"
        onKeyDown={handleKeyDown}
        className="relative z-10 w-full max-w-xl rounded-2xl border shadow-2xl overflow-hidden animate-slide-down"
        style={{
          backgroundColor: 'var(--sk-surface)',
          borderColor: 'var(--sk-border)',
          color: 'var(--sk-text)',
        }}
      >
        <div
          className="px-4 py-3 border-b flex items-center gap-2.5"
          style={{ backgroundColor: 'var(--sk-surface-2)', borderColor: 'var(--sk-border)' }}
        >
          <Search className="w-4 h-4 shrink-0" style={{ color: 'var(--sk-accent-soft)' }} />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Ne yapmak istersiniz? (örn. kira, sunum, sansür, kasa, fatura)..."
            className="w-full bg-transparent text-sm focus:outline-none"
            style={{ color: 'var(--sk-text-strong)' }}
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="p-1 rounded sk-btn-ghost cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto p-2 space-y-1">
          {filtered.length === 0 ? (
            <div className="py-8 text-center text-xs" style={{ color: 'var(--sk-muted)' }}>
              Eşleşen bir işlem bulunamadı.
            </div>
          ) : (
            filtered.map((cmd, idx) => {
              const Icon = cmd.icon;
              const active = idx === selectedIndex;
              return (
                <button
                  key={cmd.id}
                  type="button"
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={() => {
                    cmd.run?.();
                    onClose();
                  }}
                  className="w-full px-3 py-2.5 rounded-xl flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
                  style={{
                    backgroundColor: active ? 'var(--sk-hover)' : 'transparent',
                    color: active ? 'var(--sk-text-strong)' : 'var(--sk-text)',
                  }}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Icon
                      className="w-4 h-4 shrink-0"
                      style={{ color: active ? 'var(--sk-accent-soft)' : 'var(--sk-muted)' }}
                    />
                    <span className="text-xs font-medium truncate">{cmd.label}</span>
                  </div>
                  <span
                    className="text-[10px] shrink-0 px-2 py-0.5 rounded-full"
                    style={{ backgroundColor: 'var(--sk-surface-2)', color: 'var(--sk-dim)' }}
                  >
                    {cmd.group}
                  </span>
                </button>
              );
            })
          )}
        </div>

        <div
          className="px-4 py-2 border-t flex items-center justify-between gap-2 text-[11px] flex-wrap"
          style={{
            backgroundColor: 'var(--sk-surface-2)',
            borderColor: 'var(--sk-border)',
            color: 'var(--sk-dim)',
          }}
        >
          <span>Kısayollar: J / K ile risk kartları arası gez · 1 / 2 / 3 ile karar ver</span>
          <span className="font-mono-tabular">ESC Kapat</span>
        </div>
      </div>
    </div>
  );
}
