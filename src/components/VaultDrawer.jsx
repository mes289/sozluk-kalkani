import { useMemo, useRef, useState } from 'react';
import {
  X,
  Archive,
  Search,
  Trash2,
  Download,
  Lock,
  Unlock,
  ShieldCheck,
  Upload,
  RotateCcw,
  FileDown,
  FolderOpen,
  Flame,
  Plus,
  Users,
  AlertTriangle,
  KeyRound,
  Wallet,
} from 'lucide-react';
import {
  FAMILY_REDLINE_PRESETS,
  applyFamilyRedLinePreset,
  createCustomRedLine,
  exportRedLinesJson,
  importRedLinesJson,
} from '../utils/redLineRules';
import {
  VAULT_STATUSES,
  VAULT_TAGS,
  decryptVaultBackup,
  disablePinLock,
  enablePinLock,
  encryptVaultBackup,
  exportVaultToJson,
  exportVaultToMarkdown,
  getLockConfig,
  summarizeVaultCommitments,
  verifyPinLock,
} from '../utils/vaultStorage';
import {
  exportRulePackJson,
  resetRulePack,
  saveCustomRulePack,
  validateRulePackJson,
} from '../engine/rulePack';

/**
 * Kişisel Kasa, Yaklaşan Taahhüt Panosu, Aile Kırmızı Çizgi Profilleri,
 * İsteğe Bağlı PIN Kilidi & Şifreli Yedek (AES-GCM)
 */
export default function VaultDrawer({
  isOpen,
  onClose,
  items,
  onDeleteItem,
  onUpdateItemStatus,
  onLoadItem,
  onRestoreBackup,
  monthlyBudgetLimit = 25000,
  onChangeMonthlyBudgetLimit,
  rulePack,
  onChangeRulePack,
  redLineRules = [],
  onChangeRedLineRules,
  theme,
}) {
  const ruleFileRef = useRef(null);
  const redlineImportRef = useRef(null);
  const encryptedImportRef = useRef(null);

  const [activeTab, setActiveTab] = useState('vault'); // 'vault' | 'redlines' | 'security' | 'rules'
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'active' | 'expiring' | 'archived'
  const [newRedKeyword, setNewRedKeyword] = useState('');
  const [newRedLabel, setNewRedLabel] = useState('');
  const [redlineNotice, setRedlineNotice] = useState(null);
  const [query, setQuery] = useState('');
  const [tagFilter, setTagFilter] = useState('Tümü');

  // PIN Kilidi & Şifreli Yedek durumu
  const [lockCfg, setLockCfg] = useState(() => getLockConfig());
  const [isUnlocked, setIsUnlocked] = useState(() => !getLockConfig().enabled);
  const [pinInput, setPinInput] = useState('');
  const [newPin, setNewPin] = useState('');
  const [pinMessage, setPinMessage] = useState(null);

  const [backupPassword, setBackupPassword] = useState('');
  const [backupNotice, setBackupNotice] = useState(null);
  const [ruleNotice, setRuleNotice] = useState(null);

  const commitmentSummary = useMemo(
    () => summarizeVaultCommitments(items, monthlyBudgetLimit),
    [items, monthlyBudgetLimit]
  );

  const filteredItems = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('tr-TR');
    return items.filter((item) => {
      if (statusFilter !== 'all' && (item.status || 'active') !== statusFilter) return false;
      if (tagFilter !== 'Tümü' && item.tag !== tagFilter) return false;
      if (!q) return true;
      return (
        item.title.toLocaleLowerCase('tr-TR').includes(q) ||
        item.text.toLocaleLowerCase('tr-TR').includes(q) ||
        item.contractTypeLabel.toLocaleLowerCase('tr-TR').includes(q)
      );
    });
  }, [items, query, tagFilter, statusFilter]);

  if (!isOpen) return null;

  const triggerDownload = (content, filename, mime) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleUnlock = async (e) => {
    e.preventDefault();
    const ok = await verifyPinLock(pinInput);
    if (ok) {
      setIsUnlocked(true);
      setPinInput('');
      setPinMessage(null);
    } else {
      setPinMessage({ type: 'err', text: 'Hatalı PIN. Lütfen tekrar deneyin.' });
    }
  };

  const handleEnablePin = async (e) => {
    e.preventDefault();
    const res = await enablePinLock(newPin);
    if (res.ok) {
      setLockCfg(getLockConfig());
      setNewPin('');
      setIsUnlocked(true);
      setPinMessage({ type: 'ok', text: 'Yerel PIN kilidi etkinleştirildi.' });
    } else {
      setPinMessage({ type: 'err', text: res.error });
    }
  };

  const handleDisablePin = () => {
    disablePinLock();
    setLockCfg({ enabled: false });
    setIsUnlocked(true);
    setPinMessage({ type: 'ok', text: 'PIN kilidi kapatıldı.' });
  };

  const handleExportEncryptedBackup = async () => {
    const res = await encryptVaultBackup(
      {
        vaultItems: items,
        redLineRules,
        monthlyBudgetLimit,
        theme,
      },
      backupPassword
    );
    if (res.ok) {
      triggerDownload(
        res.encryptedJson,
        `lexdetectors-sifreli-yedek-${new Date().toISOString().slice(0, 10)}.json`,
        'application/json;charset=utf-8'
      );
      setBackupNotice({
        type: 'ok',
        text: 'Şifreli yedek dosyası cihazınıza indirildi (AES-GCM 256-bit).',
      });
    } else {
      setBackupNotice({ type: 'err', text: res.error });
    }
  };

  const handleImportEncryptedBackup = (file) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (e) => {
      const res = await decryptVaultBackup(String(e.target?.result || ''), backupPassword);
      if (res.ok && res.payload) {
        onRestoreBackup?.(res.payload);
        setBackupNotice({
          type: 'ok',
          text: 'Şifreli yedek başarıyla çözüldü ve yerel verileriniz geri yüklendi.',
        });
      } else {
        setBackupNotice({ type: 'err', text: res.error });
      }
    };
    reader.readAsText(file, 'UTF-8');
  };

  const handleImportRedLines = (file) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      const res = importRedLinesJson(String(e.target?.result || ''));
      if (res.ok) {
        onChangeRedLineRules?.(res.rules);
        setRedlineNotice({ type: 'ok', text: 'Paylaşılan kırmızı çizgi profili içe aktarıldı.' });
      } else {
        setRedlineNotice({ type: 'err', text: res.error });
      }
    };
    reader.readAsText(file, 'UTF-8');
  };

  const handleImportRulePack = (file) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      const res = validateRulePackJson(String(e.target?.result || ''));
      if (res.ok) {
        saveCustomRulePack(res.rulePack);
        onChangeRulePack(res.rulePack);
        setRuleNotice({
          type: 'ok',
          text: `Kural paketi v${res.rulePack.version} doğrulandı ve yüklendi.`,
        });
      } else {
        setRuleNotice({ type: 'err', text: res.error });
      }
    };
    reader.readAsText(file, 'UTF-8');
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-[2px]">
      <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />
      <aside
        aria-label="Kişisel Kasa ve Taahhüt Panosu"
        className="relative z-10 w-full max-w-lg h-full flex flex-col border-l shadow-2xl overflow-hidden animate-slide-down"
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
            <Archive className="w-4 h-4" style={{ color: 'var(--sk-accent-soft)' }} />
            <div>
              <h2 className="text-sm font-semibold" style={{ color: 'var(--sk-text-strong)' }}>
                Kişisel Kasa & Taahhüt Panosu
              </h2>
              <p className="text-xs" style={{ color: 'var(--sk-muted)' }}>
                Veriler yalnızca kendi cihazınızda saklanır
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kasayı kapat"
            className="p-1.5 rounded-lg sk-btn-ghost cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Sekmeler */}
        <div
          className="shrink-0 px-4 py-2 border-b flex items-center gap-1 overflow-x-auto"
          style={{ borderColor: 'var(--sk-border)', backgroundColor: 'var(--sk-bg)' }}
        >
          {[
            { id: 'vault', label: `Kasa (${items.length})` },
            {
              id: 'redlines',
              label: `Kırmızı Çizgiler (${redLineRules.filter((r) => r.enabled).length})`,
            },
            { id: 'security', label: lockCfg.enabled ? 'Kilit & Yedek' : 'Kilit & Yedek' },
            { id: 'rules', label: `Kurallar v${rulePack.version}` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className="px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
              style={{
                backgroundColor: activeTab === tab.id ? 'var(--sk-hover)' : 'transparent',
                color: activeTab === tab.id ? 'var(--sk-text-strong)' : 'var(--sk-muted)',
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Kilitli Ekran Koruması */}
        {activeTab === 'vault' && lockCfg.enabled && !isUnlocked ? (
          <div className="flex-1 flex items-center justify-center p-6">
            <form onSubmit={handleUnlock} className="w-full max-w-xs space-y-3 text-center">
              <div
                className="mx-auto w-12 h-12 rounded-xl border flex items-center justify-center"
                style={{ backgroundColor: 'var(--sk-bg)', borderColor: 'var(--sk-border)' }}
              >
                <Lock className="w-5 h-5" style={{ color: 'var(--sk-accent-soft)' }} />
              </div>
              <h3 className="text-sm font-semibold" style={{ color: 'var(--sk-text-strong)' }}>
                Kişisel Kasa Kilitli
              </h3>
              <p className="text-xs" style={{ color: 'var(--sk-muted)' }}>
                Kayıtlarınızı görmek için belirlediğiniz PIN kodunu girin.
              </p>
              <input
                type="password"
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                placeholder="PIN kodunuz..."
                className="w-full px-3 py-2 rounded-lg border text-sm text-center font-mono-tabular focus:outline-none"
                style={{
                  backgroundColor: 'var(--sk-bg)',
                  borderColor: 'var(--sk-border)',
                  color: 'var(--sk-text-strong)',
                }}
              />
              {pinMessage && (
                <p className="text-xs" style={{ color: 'var(--sk-red)' }}>
                  {pinMessage.text}
                </p>
              )}
              <button
                type="submit"
                className="w-full py-2 text-xs font-medium sk-btn-primary cursor-pointer"
              >
                Kilidi Aç
              </button>
            </form>
          </div>
        ) : activeTab === 'vault' ? (
          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {/* Yaklaşan Taahhüt & Aylık Bütçe Panosu */}
            <div
              className="p-3.5 rounded-xl border space-y-3"
              style={{ backgroundColor: 'var(--sk-bg)', borderColor: 'var(--sk-border)' }}
            >
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <Wallet className="w-4 h-4" style={{ color: 'var(--sk-accent-soft)' }} />
                  <span className="text-xs font-semibold" style={{ color: 'var(--sk-text-strong)' }}>
                    Aylık Taahhüt & Bütçe Özeti
                  </span>
                </div>
                <label className="flex items-center gap-1.5 text-[11px]">
                  <span style={{ color: 'var(--sk-muted)' }}>Sınır:</span>
                  <input
                    type="number"
                    min="0"
                    step="1000"
                    value={monthlyBudgetLimit}
                    onChange={(e) =>
                      onChangeMonthlyBudgetLimit?.(Math.max(0, Number(e.target.value) || 0))
                    }
                    className="w-24 px-2 py-0.5 rounded border text-right font-mono-tabular text-xs focus:outline-none"
                    style={{
                      backgroundColor: 'var(--sk-surface)',
                      borderColor: 'var(--sk-border)',
                      color: 'var(--sk-text-strong)',
                    }}
                  />
                  <span style={{ color: 'var(--sk-dim)' }}>TL</span>
                </label>
              </div>

              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="p-2 rounded-lg" style={{ backgroundColor: 'var(--sk-surface)' }}>
                  <div className="text-[10px]" style={{ color: 'var(--sk-dim)' }}>
                    Aktif
                  </div>
                  <div className="text-sm font-mono-tabular font-bold" style={{ color: 'var(--sk-green)' }}>
                    {commitmentSummary.activeCount}
                  </div>
                </div>
                <div className="p-2 rounded-lg" style={{ backgroundColor: 'var(--sk-surface)' }}>
                  <div className="text-[10px]" style={{ color: 'var(--sk-dim)' }}>
                    İptal Yakın
                  </div>
                  <div className="text-sm font-mono-tabular font-bold" style={{ color: 'var(--sk-amber)' }}>
                    {commitmentSummary.expiringCount}
                  </div>
                </div>
                <div className="p-2 rounded-lg" style={{ backgroundColor: 'var(--sk-surface)' }}>
                  <div className="text-[10px]" style={{ color: 'var(--sk-dim)' }}>
                    Aylık Toplam
                  </div>
                  <div
                    className="text-xs font-mono-tabular font-bold mt-0.5"
                    style={{
                      color: commitmentSummary.budgetExceeded
                        ? 'var(--sk-red)'
                        : 'var(--sk-text-strong)',
                    }}
                  >
                    {commitmentSummary.totalMonthlyBurden.toLocaleString('tr-TR')} TL
                  </div>
                </div>
              </div>

              {/* Bütçe Çubuğu */}
              <div className="w-full h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--sk-surface)' }}>
                <div
                  className="h-full transition-all"
                  style={{
                    width: `${Math.min(100, commitmentSummary.budgetUsagePercent)}%`,
                    backgroundColor: commitmentSummary.budgetExceeded
                      ? 'var(--sk-red)'
                      : commitmentSummary.budgetUsagePercent >= 80
                      ? 'var(--sk-amber)'
                      : 'var(--sk-green)',
                  }}
                />
              </div>

              {commitmentSummary.budgetExceeded && (
                <div
                  className="px-2.5 py-2 rounded-lg text-xs flex items-start gap-2"
                  style={{ backgroundColor: 'var(--sk-red-bg)', color: 'var(--sk-red)' }}
                >
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>
                    Bütçe Aşımı: Aktif taahhütlerinizin aylık toplamı (
                    {commitmentSummary.totalMonthlyBurden.toLocaleString('tr-TR')} TL), belirlediğiniz{' '}
                    {commitmentSummary.budgetLimit.toLocaleString('tr-TR')} TL sınırını aşıyor.
                  </span>
                </div>
              )}

              {commitmentSummary.collidingMonths.length > 0 && (
                <div
                  className="px-2.5 py-2 rounded-lg text-xs flex items-start gap-2"
                  style={{ backgroundColor: 'var(--sk-amber-bg)', color: 'var(--sk-amber)' }}
                >
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>
                    Tarih Çakışması: {commitmentSummary.collidingMonths[0].month} döneminde birden
                    fazla belgenin iptal penceresi çakışıyor (
                    {commitmentSummary.collidingMonths[0].titles.join(', ')}).
                  </span>
                </div>
              )}
            </div>

            {/* Durum Filtreleri: Tümü / Aktif / İptal Penceresi Yakın / Arşiv */}
            <div className="flex items-center gap-1.5 flex-wrap">
              {[
                { id: 'all', label: 'Tümü' },
                ...VAULT_STATUSES,
              ].map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setStatusFilter(st.id)}
                  className="px-2.5 py-1 rounded-lg text-xs font-medium border cursor-pointer"
                  style={{
                    backgroundColor: statusFilter === st.id ? 'var(--sk-hover)' : 'transparent',
                    borderColor: statusFilter === st.id ? 'var(--sk-accent-soft)' : 'var(--sk-border)',
                    color: statusFilter === st.id ? 'var(--sk-text-strong)' : 'var(--sk-muted)',
                  }}
                >
                  {st.label}
                </button>
              ))}
            </div>

            {/* Arama & Etiket Filtresi */}
            <div className="space-y-2.5">
              <div
                className="flex items-center gap-2 px-3 py-2 rounded-lg border"
                style={{ backgroundColor: 'var(--sk-bg)', borderColor: 'var(--sk-border)' }}
              >
                <Search className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--sk-muted)' }} />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Belge başlığı veya metin içinde ara..."
                  className="w-full bg-transparent text-xs focus:outline-none"
                  style={{ color: 'var(--sk-text-strong)' }}
                />
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                {['Tümü', ...VAULT_TAGS].map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setTagFilter(tag)}
                    className="px-2.5 py-1 rounded-full text-[11px] font-medium border cursor-pointer"
                    style={{
                      backgroundColor: tagFilter === tag ? 'var(--sk-hover)' : 'transparent',
                      borderColor:
                        tagFilter === tag ? 'var(--sk-accent-soft)' : 'var(--sk-border)',
                      color: tagFilter === tag ? 'var(--sk-text-strong)' : 'var(--sk-muted)',
                    }}
                  >
                    {tag}
                  </button>
                ))}
              </div>
            </div>

            {/* Kayıt Listesi */}
            {filteredItems.length === 0 ? (
              <div
                className="p-6 rounded-xl border text-center space-y-2"
                style={{ backgroundColor: 'var(--sk-bg)', borderColor: 'var(--sk-border)' }}
              >
                <p className="text-xs font-medium" style={{ color: 'var(--sk-text-strong)' }}>
                  Bu görünümde kayıtlı belge bulunmuyor
                </p>
                <p className="text-xs" style={{ color: 'var(--sk-muted)' }}>
                  Bir belgeyi inceledikten sonra sağ üstteki &ldquo;Kasaya Ekle&rdquo; butonuyla
                  buraya ekleyebilirsiniz.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredItems.map((item) => (
                  <div
                    key={item.id}
                    className="p-3.5 rounded-xl border space-y-2"
                    style={{ backgroundColor: 'var(--sk-bg)', borderColor: 'var(--sk-border)' }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className="text-xs font-semibold truncate"
                            style={{ color: 'var(--sk-text-strong)' }}
                          >
                            {item.title}
                          </span>
                          <span
                            className="px-2 py-0.5 rounded-full text-[10px] font-medium border"
                            style={{
                              borderColor: 'var(--sk-border)',
                              color: 'var(--sk-accent-soft)',
                            }}
                          >
                            {item.tag}
                          </span>
                        </div>
                        <div
                          className="text-[11px] font-mono-tabular mt-0.5 flex items-center gap-2 flex-wrap"
                          style={{ color: 'var(--sk-muted)' }}
                        >
                          <span>
                            Puan: {item.trapScore}/100 · {item.redCount} Kırmızı
                          </span>
                          {item.monthlyAmount > 0 && (
                            <span style={{ color: 'var(--sk-accent-soft)' }}>
                              {item.monthlyAmount.toLocaleString('tr-TR')} TL/ay
                            </span>
                          )}
                          {item.lastCancelDateFormatted && (
                            <span style={{ color: 'var(--sk-amber)' }}>
                              Son İptal: {item.lastCancelDateFormatted}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            onLoadItem(item);
                            onClose();
                          }}
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] sk-btn-ghost cursor-pointer"
                        >
                          <FolderOpen className="w-3 h-3" />
                          Aç
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteItem(item.id)}
                          title="Kaydı sil"
                          className="p-1.5 sk-btn-ghost cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>

                    {/* Durum Seçici */}
                    <div className="flex items-center gap-1.5 pt-1">
                      {VAULT_STATUSES.map((st) => {
                        const isCur = (item.status || 'active') === st.id;
                        return (
                          <button
                            key={st.id}
                            type="button"
                            onClick={() => onUpdateItemStatus?.(item.id, st.id)}
                            className="px-2 py-0.5 rounded text-[10.5px] font-medium cursor-pointer"
                            style={{
                              backgroundColor: isCur
                                ? st.id === 'expiring'
                                  ? 'var(--sk-amber-bg)'
                                  : st.id === 'active'
                                  ? 'var(--sk-green-bg)'
                                  : 'var(--sk-hover)'
                                : 'transparent',
                              color: isCur
                                ? st.id === 'expiring'
                                  ? 'var(--sk-amber)'
                                  : st.id === 'active'
                                  ? 'var(--sk-green)'
                                  : 'var(--sk-text-strong)'
                                : 'var(--sk-dim)',
                            }}
                          >
                            {st.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Kasa Dışa Aktarım */}
            {items.length > 0 && (
              <div className="pt-2 flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() =>
                    triggerDownload(
                      exportVaultToJson(items),
                      'lexdetectors-kasa.json',
                      'application/json;charset=utf-8'
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium sk-btn-ghost cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  JSON Dışa Aktar
                </button>
                <button
                  type="button"
                  onClick={() =>
                    triggerDownload(
                      exportVaultToMarkdown(items),
                      'lexdetectors-kasa.md',
                      'text/markdown;charset=utf-8'
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium sk-btn-ghost cursor-pointer"
                >
                  <FileDown className="w-3.5 h-3.5" />
                  Markdown Dışa Aktar
                </button>
                {lockCfg.enabled && (
                  <button
                    type="button"
                    onClick={() => setIsUnlocked(false)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium sk-btn-ghost cursor-pointer ml-auto"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    Kilitle
                  </button>
                )}
              </div>
            )}
          </div>
        ) : activeTab === 'redlines' ? (
          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {/* Aile / Profil Hazır Kırmızı Çizgi Setleri */}
            <div
              className="p-3.5 rounded-xl border space-y-2.5"
              style={{ backgroundColor: 'var(--sk-bg)', borderColor: 'var(--sk-border)' }}
            >
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4" style={{ color: 'var(--sk-accent-soft)' }} />
                <h3 className="text-xs font-semibold" style={{ color: 'var(--sk-text-strong)' }}>
                  Hazır Aile / Profil Setleri (Tek Tıkla Uygula)
                </h3>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {FAMILY_REDLINE_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      const next = applyFamilyRedLinePreset(preset.id, redLineRules);
                      onChangeRedLineRules?.(next);
                      setRedlineNotice({
                        type: 'ok',
                        text: `"${preset.name}" kırmızı çizgi profili uygulandı.`,
                      });
                    }}
                    className="p-2.5 rounded-lg border text-left space-y-0.5 cursor-pointer transition-colors"
                    style={{
                      backgroundColor: 'var(--sk-surface)',
                      borderColor: 'var(--sk-border)',
                    }}
                  >
                    <div className="text-xs font-semibold" style={{ color: 'var(--sk-text-strong)' }}>
                      {preset.name}
                    </div>
                    <div className="text-[10.5px] line-clamp-2" style={{ color: 'var(--sk-muted)' }}>
                      {preset.description}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Aktif Kurallar */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold flex items-center gap-1.5" style={{ color: 'var(--sk-text-strong)' }}>
                  <Flame className="w-3.5 h-3.5" style={{ color: 'var(--sk-red)' }} />
                  Kırmızı Çizgi Kurallarınız
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      triggerDownload(
                        exportRedLinesJson(redLineRules),
                        'lexdetectors-kirmizi-cizgiler.json',
                        'application/json;charset=utf-8'
                      )
                    }
                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] sk-btn-ghost cursor-pointer"
                  >
                    <Download className="w-3 h-3" />
                    Paylaş (.json)
                  </button>
                  <button
                    type="button"
                    onClick={() => redlineImportRef.current?.click()}
                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] sk-btn-ghost cursor-pointer"
                  >
                    <Upload className="w-3 h-3" />
                    Yükle
                  </button>
                  <input
                    ref={redlineImportRef}
                    type="file"
                    accept=".json,application/json"
                    className="hidden"
                    onChange={(e) => {
                      handleImportRedLines(e.target.files?.[0]);
                      e.target.value = '';
                    }}
                  />
                </div>
              </div>

              {redlineNotice && (
                <div
                  className="px-3 py-1.5 rounded-lg text-xs"
                  style={{
                    backgroundColor:
                      redlineNotice.type === 'ok' ? 'var(--sk-green-bg)' : 'var(--sk-red-bg)',
                    color: redlineNotice.type === 'ok' ? 'var(--sk-green)' : 'var(--sk-red)',
                  }}
                >
                  {redlineNotice.text}
                </div>
              )}

              {redLineRules.map((rule) => (
                <div
                  key={rule.id}
                  className="p-3 rounded-lg border flex items-center justify-between gap-2"
                  style={{
                    backgroundColor: rule.enabled ? 'var(--sk-red-bg)' : 'var(--sk-bg)',
                    borderColor: rule.enabled ? 'var(--sk-red-border)' : 'var(--sk-border)',
                  }}
                >
                  <label className="flex items-center gap-2.5 flex-1 min-w-0 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(rule.enabled)}
                      onChange={() =>
                        onChangeRedLineRules?.(
                          redLineRules.map((r) =>
                            r.id === rule.id ? { ...r, enabled: !r.enabled } : r
                          )
                        )
                      }
                      className="cursor-pointer"
                    />
                    <div className="min-w-0">
                      <div
                        className="text-xs font-medium truncate"
                        style={{ color: 'var(--sk-text-strong)' }}
                      >
                        {rule.label}
                      </div>
                      {rule.type === 'custom' && (
                        <div
                          className="text-[10.5px] font-mono-tabular"
                          style={{ color: 'var(--sk-muted)' }}
                        >
                          Aranan ifade: “{rule.keyword}”
                        </div>
                      )}
                    </div>
                  </label>

                  {rule.type === 'custom' && (
                    <button
                      type="button"
                      onClick={() =>
                        onChangeRedLineRules?.(redLineRules.filter((r) => r.id !== rule.id))
                      }
                      title="Özel kuralı sil"
                      className="p-1 sk-btn-ghost cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const created = createCustomRedLine(newRedKeyword, newRedLabel);
                if (!created) return;
                onChangeRedLineRules?.([...redLineRules, created]);
                setNewRedKeyword('');
                setNewRedLabel('');
              }}
              className="p-3.5 rounded-xl border space-y-2.5"
              style={{ backgroundColor: 'var(--sk-bg)', borderColor: 'var(--sk-border)' }}
            >
              <div className="text-xs font-semibold" style={{ color: 'var(--sk-text-strong)' }}>
                Kendi Kırmızı Çizgini Ekle
              </div>
              <input
                type="text"
                value={newRedKeyword}
                onChange={(e) => setNewRedKeyword(e.target.value)}
                placeholder="Yasak ifade (ör. noter, tahkim, depozito)..."
                className="w-full px-2.5 py-1.5 rounded-md border text-xs focus:outline-none"
                style={{
                  backgroundColor: 'var(--sk-surface)',
                  borderColor: 'var(--sk-border)',
                  color: 'var(--sk-text-strong)',
                }}
              />
              <input
                type="text"
                value={newRedLabel}
                onChange={(e) => setNewRedLabel(e.target.value)}
                placeholder="Kısa kural adı (isteğe bağlı)..."
                className="w-full px-2.5 py-1.5 rounded-md border text-xs focus:outline-none"
                style={{
                  backgroundColor: 'var(--sk-surface)',
                  borderColor: 'var(--sk-border)',
                  color: 'var(--sk-text-strong)',
                }}
              />
              <button
                type="submit"
                disabled={newRedKeyword.trim().length < 2}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium sk-btn-primary cursor-pointer disabled:opacity-40"
              >
                <Plus className="w-3.5 h-3.5" />
                Kuralı Kaydet
              </button>
            </form>
          </div>
        ) : activeTab === 'security' ? (
          <div className="flex-1 overflow-y-auto p-5 space-y-5">
            {/* 1. Şifreli Yedek (AES-GCM 256-bit) */}
            <div
              className="p-4 rounded-xl border space-y-3"
              style={{ backgroundColor: 'var(--sk-bg)', borderColor: 'var(--sk-border)' }}
            >
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4" style={{ color: 'var(--sk-accent-soft)' }} />
                <h3 className="text-xs font-semibold" style={{ color: 'var(--sk-text-strong)' }}>
                  Parola Korumalı Şifreli Yedek (AES-GCM)
                </h3>
              </div>
              <p className="text-xs leading-relaxed" style={{ color: 'var(--sk-muted)' }}>
                Kasa kayıtlarınızı, kırmızı çizgilerinizi ve tema ayarlarınızı kendi parolanızla
                cihaz içinde şifreleyip yedekleyebilir veya başka bir tarayıcıya aktarabilirsiniz.
              </p>

              <input
                type="password"
                value={backupPassword}
                onChange={(e) => setBackupPassword(e.target.value)}
                placeholder="Yedek parolası (en az 4 karakter)..."
                className="w-full px-3 py-2 rounded-lg border text-xs focus:outline-none"
                style={{
                  backgroundColor: 'var(--sk-surface)',
                  borderColor: 'var(--sk-border)',
                  color: 'var(--sk-text-strong)',
                }}
              />

              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={handleExportEncryptedBackup}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium sk-btn-primary cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Şifreli Yedek İndir
                </button>
                <button
                  type="button"
                  onClick={() => encryptedImportRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium sk-btn-ghost cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Yedekten Geri Yükle
                </button>
                <input
                  ref={encryptedImportRef}
                  type="file"
                  accept=".json,application/json"
                  className="hidden"
                  onChange={(e) => {
                    handleImportEncryptedBackup(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
              </div>

              {backupNotice && (
                <div
                  className="px-3 py-2 rounded-lg text-xs"
                  style={{
                    backgroundColor:
                      backupNotice.type === 'ok' ? 'var(--sk-green-bg)' : 'var(--sk-red-bg)',
                    color: backupNotice.type === 'ok' ? 'var(--sk-green)' : 'var(--sk-red)',
                  }}
                >
                  {backupNotice.text}
                </div>
              )}
            </div>

            {/* 2. İsteğe Bağlı Yerel PIN Kilidi */}
            <div
              className="p-4 rounded-xl border space-y-3"
              style={{ backgroundColor: 'var(--sk-bg)', borderColor: 'var(--sk-border)' }}
            >
              <div className="flex items-center gap-2">
                {lockCfg.enabled ? (
                  <Lock className="w-4 h-4" style={{ color: 'var(--sk-green)' }} />
                ) : (
                  <Unlock className="w-4 h-4" style={{ color: 'var(--sk-muted)' }} />
                )}
                <h3 className="text-xs font-semibold" style={{ color: 'var(--sk-text-strong)' }}>
                  Yerel Ekran PIN Kilidi (Varsayılan Kapalı)
                </h3>
              </div>
              <p className="text-xs leading-relaxed" style={{ color: 'var(--sk-muted)' }}>
                Ortak kullanılan bilgisayarlarda Kasa geçmişini gizlemek için yerel PIN kilidi
                ekleyebilirsiniz.
              </p>

              {!lockCfg.enabled ? (
                <form onSubmit={handleEnablePin} className="space-y-2.5">
                  <input
                    type="password"
                    value={newPin}
                    onChange={(e) => setNewPin(e.target.value)}
                    placeholder="Yeni PIN (en az 4 karakter)..."
                    className="w-full px-3 py-2 rounded-lg border text-xs font-mono-tabular focus:outline-none"
                    style={{
                      backgroundColor: 'var(--sk-surface)',
                      borderColor: 'var(--sk-border)',
                      color: 'var(--sk-text-strong)',
                    }}
                  />
                  <button
                    type="submit"
                    className="px-4 py-1.5 text-xs font-medium sk-btn-primary cursor-pointer"
                  >
                    PIN Kilidini Aç
                  </button>
                </form>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIsUnlocked(false);
                      setActiveTab('vault');
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium sk-btn-primary cursor-pointer"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    Kasayı Şimdi Kilitle
                  </button>
                  <button
                    type="button"
                    onClick={handleDisablePin}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium sk-btn-ghost cursor-pointer"
                  >
                    <Unlock className="w-3.5 h-3.5" />
                    Kilidi Kaldır
                  </button>
                </div>
              )}

              {pinMessage && (
                <div
                  className="px-3 py-2 rounded-lg text-xs"
                  style={{
                    backgroundColor:
                      pinMessage.type === 'ok' ? 'var(--sk-green-bg)' : 'var(--sk-red-bg)',
                    color: pinMessage.type === 'ok' ? 'var(--sk-green)' : 'var(--sk-red)',
                  }}
                >
                  {pinMessage.text}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            <div
              className="p-4 rounded-xl border space-y-2.5"
              style={{ backgroundColor: 'var(--sk-bg)', borderColor: 'var(--sk-border)' }}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4" style={{ color: 'var(--sk-green)' }} />
                  <div>
                    <h3 className="text-xs font-semibold" style={{ color: 'var(--sk-text-strong)' }}>
                      {rulePack.name}
                    </h3>
                    <p className="text-[10.5px]" style={{ color: 'var(--sk-muted)' }}>
                      SözlükKalkanı Kural Motoru
                    </p>
                  </div>
                </div>
                <span
                  className="px-2 py-0.5 rounded-full text-[11px] font-mono-tabular border"
                  style={{
                    backgroundColor: 'var(--sk-green-bg)',
                    borderColor: 'var(--sk-green-border)',
                    color: 'var(--sk-green)',
                  }}
                >
                  v{rulePack.version}
                </span>
              </div>

              <div
                className="grid grid-cols-2 gap-2 text-xs font-mono-tabular pt-1"
                style={{ color: 'var(--sk-muted)' }}
              >
                <div>Güncelleme: {rulePack.updatedAt}</div>
                <div>Çevrimdışı: Hazır</div>
                <div>Belirsiz Kalıp: {rulePack.vaguePatternCount}</div>
                <div>Özel Ek Kural: {rulePack.customRiskKeywords?.length || 0}</div>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() =>
                  triggerDownload(
                    exportRulePackJson(rulePack),
                    `lexdetectors-kurallar-v${rulePack.version}.json`,
                    'application/json;charset=utf-8'
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium sk-btn-ghost cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Yedek JSON İndir
              </button>
              <button
                type="button"
                onClick={() => ruleFileRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium sk-btn-ghost cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                Paket İçe Aktar
              </button>
              <button
                type="button"
                onClick={() => {
                  const base = resetRulePack();
                  onChangeRulePack(base);
                  setRuleNotice({ type: 'ok', text: 'Varsayılan çekirdek kural setine sıfırlandı.' });
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium sk-btn-ghost cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Sıfırla
              </button>
              <input
                ref={ruleFileRef}
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={(e) => {
                  handleImportRulePack(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
            </div>

            {ruleNotice && (
              <div
                className="px-3 py-2 rounded-lg text-xs"
                style={{
                  backgroundColor:
                    ruleNotice.type === 'ok' ? 'var(--sk-green-bg)' : 'var(--sk-red-bg)',
                  color: ruleNotice.type === 'ok' ? 'var(--sk-green)' : 'var(--sk-red)',
                }}
              >
                {ruleNotice.text}
              </div>
            )}
          </div>
        )}
      </aside>
    </div>
  );
}
