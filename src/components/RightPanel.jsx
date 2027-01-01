import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ShieldCheck,
  ArrowRight,
  CheckCircle2,
  ArrowDown,
  Copy,
  Check,
  Shield,
  BookmarkPlus,
  SearchCheck,
  Cookie,
  Calculator,
  Crosshair,
  Gauge,
  ChevronDown,
  Download,
  MoreHorizontal,
  ImageDown,
  AlertTriangle,
  EyeOff,
  ListOrdered,
  Scale,
} from 'lucide-react';
import { getScenariosForProfile } from '../data/scenarios';
import { getDomainProfile } from '../engine/domainProfiles';
import { buildPriorityMatrix } from '../engine/forensics';
import { analyzeContract, formatMessagePack } from '../engine/analyzer';
import { redactSensitiveText } from '../utils/redaction';
import { VAULT_TAGS, inferDefaultVaultTag } from '../utils/vaultStorage';
import Logo from './Logo';
import RiskCard from './RiskCard';
import MoneyDateGrid from './MoneyDateGrid';
import MissingProtectionsCard from './MissingProtectionsCard';
import PreSignChecklist from './PreSignChecklist';
import QuestionsSection from './QuestionsSection';
import CancellationCalculatorCard from './CancellationCalculatorCard';
import AcceptanceSimulator from './AcceptanceSimulator';
import FinanceSimulatorPanel from './FinanceSimulatorPanel';

/**
 * Sağ Panel (%55):
 * - Yapışkan özet çubuğu: Risk Puanı + 3 tonlu Mesaj Paketi + Kasa + Dışa Aktar ▾ (Sansürlü Paylaşım & 60 Saniye Kalkanı)
 * - Canlı 3'lü Etki Şeridi + Belge Adli Bulguları (çelişki, gizli ücret, fiil dengesi)
 * - Madde Önceliklendirme Matrisi ("Önce Şu Maddeleri Değiştir")
 * - Hesapla & Senaryo sekmesinde İnteraktif Zam/Erken Çıkış/Taksit Simülatörü
 */
export default function RightPanel({
  result,
  orderedFindings,
  domainProfileId = 'contract_rent',
  onSelectScenario,
  focusedFindingId,
  keyboardFindingId,
  onFocusFinding,
  onLocateEvidence,
  onSaveToVault,
  onCopyReport,
  onDownloadMarkdown,
  onDownloadPng,
  onOpenSignShield,
  redactedSharing = false,
  onToggleRedactedSharing,
  reportCopied,
  decisionMap = {},
  decisionSummary,
  onChangeDecision,
  checklistNotes = {},
  onSaveChecklistNote,
  presentationMode = false,
}) {
  const exportMenuRef = useRef(null);
  const packMenuRef = useRef(null);
  const [rightTab, setRightTab] = useState('overview');
  const [showScoreBreakdown, setShowScoreBreakdown] = useState(false);
  const [showPriorityMatrix, setShowPriorityMatrix] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [packOpen, setPackOpen] = useState(false);
  const [copiedPackId, setCopiedPackId] = useState(null);
  const [saveOpen, setSaveOpen] = useState(false);
  const [saveTag, setSaveTag] = useState('Diğer');
  const [saveTitle, setSaveTitle] = useState('');
  const [savedFeedback, setSavedFeedback] = useState(false);
  const [previewIdx, setPreviewIdx] = useState(0);

  const activeProfile = useMemo(() => getDomainProfile(domainProfileId), [domainProfileId]);
  const emptyStateScenarios = useMemo(
    () => getScenariosForProfile(activeProfile.scenarioIds),
    [activeProfile]
  );

  useEffect(() => {
    setPreviewIdx(0);
  }, [domainProfileId]);

  const previewScenario = emptyStateScenarios[previewIdx] || emptyStateScenarios[0];
  const livePreview = useMemo(() => {
    if (!previewScenario) return null;
    return analyzeContract(previewScenario.text, undefined, domainProfileId);
  }, [previewScenario, domainProfileId]);

  const findingsList = orderedFindings || result?.findings || [];
  const priorityMatrix = useMemo(
    () => buildPriorityMatrix(findingsList, decisionMap),
    [findingsList, decisionMap]
  );

  useEffect(() => {
    const onDocClick = (e) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target)) {
        setExportOpen(false);
      }
      if (packMenuRef.current && !packMenuRef.current.contains(e.target)) {
        setPackOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  if (!result || result.isEmpty) {
    const pTrap = livePreview?.trapScore || { score: 0, level: 'safe', label: 'Güvenli' };
    const pColor =
      pTrap.level === 'high'
        ? 'var(--sk-red)'
        : pTrap.level === 'medium'
        ? 'var(--sk-amber)'
        : 'var(--sk-green)';
    const pBg =
      pTrap.level === 'high'
        ? 'var(--sk-red-bg)'
        : pTrap.level === 'medium'
        ? 'var(--sk-amber-bg)'
        : 'var(--sk-green-bg)';

    const previewItems =
      livePreview && livePreview.findings.length > 0
        ? livePreview.findings.slice(0, 2).map((f) => ({
            id: f.id,
            tag: f.categoryLabel,
            summary: f.plainTurkish,
            tone: f.severity === 'high' ? 'var(--sk-red)' : 'var(--sk-amber)',
          }))
        : [
            {
              id: 'clean-1',
              tag: 'Genel Durum',
              summary: 'Riskli madde yok • Şeffaf metin',
              tone: 'var(--sk-green)',
            },
            {
              id: 'clean-2',
              tag: 'Kullanıcı Koruması',
              summary:
                livePreview?.protectiveClauses?.[0]?.plainTurkish ||
                'Tek taraflı zam, ağır ceza veya izinsiz veri paylaşımı bulunmadı.',
              tone: 'var(--sk-green)',
            },
          ];

    return (
      <section
        className="w-full lg:w-[55%] lg:h-full lg:overflow-y-auto px-6 py-8 lg:px-10 lg:py-12 flex items-center justify-center"
        style={{ backgroundColor: 'var(--sk-bg)' }}
      >
        <div className="max-w-lg w-full text-left space-y-5">
          {/* Kısa ve Somut Giriş */}
          <div className="space-y-1.5">
            <h2
              className="text-xl lg:text-2xl font-semibold tracking-tight leading-snug"
              style={{ color: 'var(--sk-text-strong)' }}
            >
              İmza öncesi önemli maddeleri tek ekranda görün.
            </h2>
            <p className="text-sm leading-relaxed" style={{ color: 'var(--sk-muted)' }}>
              Metninizi sola yapıştırın ya da aşağıdaki canlı örnek kartından sonucu hemen
              inceleyin.
            </p>
          </div>

          {/* Örnek Değiştirici Haplar */}
          <div className="flex items-center gap-1.5 flex-wrap">
            {emptyStateScenarios.map((sc, idx) => {
              const active = idx === previewIdx;
              return (
                <button
                  key={sc.id}
                  type="button"
                  onClick={() => setPreviewIdx(idx)}
                  className="px-3 py-1 rounded-full text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap"
                  style={{
                    backgroundColor: active ? 'var(--sk-surface)' : 'transparent',
                    borderColor: active ? 'var(--sk-border-strong)' : 'var(--sk-border)',
                    color: active ? 'var(--sk-text-strong)' : 'var(--sk-muted)',
                  }}
                >
                  {sc.shortLabel}
                </button>
              );
            })}
          </div>

          {/* Canlı Önizleme / Örnek Kartı (Derinlikli yüzey) */}
          {previewScenario && (
            <div className="sk-card-elevated p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 space-y-0.5">
                  <div
                    className="text-[11px] font-medium uppercase tracking-wider"
                    style={{ color: 'var(--sk-dim)' }}
                  >
                    Canlı Önizleme · {activeProfile.label}
                  </div>
                  <h3
                    className="text-base font-semibold truncate"
                    style={{ color: 'var(--sk-text-strong)' }}
                  >
                    {previewScenario.label}
                  </h3>
                  <p className="text-xs leading-snug" style={{ color: 'var(--sk-muted)' }}>
                    {previewScenario.description}
                  </p>
                </div>

                <div
                  className="shrink-0 px-2.5 py-1 rounded-full text-xs font-mono-tabular font-semibold"
                  style={{ backgroundColor: pBg, color: pColor }}
                >
                  {pTrap.score}/100 · {pTrap.label}
                </div>
              </div>

              {/* 2 Kısa Madde Özeti */}
              <div className="space-y-2.5">
                {previewItems.map((item) => (
                  <div
                    key={item.id}
                    className="p-3 rounded-lg space-y-1"
                    style={{
                      backgroundColor: 'var(--sk-surface-2)',
                      borderLeft: `3px solid ${item.tone}`,
                    }}
                  >
                    <div className="text-[11px] font-semibold" style={{ color: item.tone }}>
                      {item.tag}
                    </div>
                    <p
                      className="text-[13px] leading-relaxed"
                      style={{ color: 'var(--sk-text-strong)' }}
                    >
                      {item.summary}
                    </p>
                  </div>
                ))}
              </div>

              {/* Kart Altı: Ana Aksiyon + Kısa Güvence */}
              <div
                className="pt-2 border-t flex items-center justify-between gap-3 flex-wrap"
                style={{ borderColor: 'var(--sk-border)' }}
              >
                <span className="text-xs" style={{ color: 'var(--sk-muted)' }}>
                  {livePreview?.findings?.length > 0
                    ? `Toplam ${livePreview.findings.length} dikkat gerektiren madde`
                    : 'Riskli madde yok • Şeffaf metin'}
                </span>

                <button
                  type="button"
                  onClick={() => onSelectScenario(previewScenario)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold sk-btn-primary cursor-pointer"
                >
                  <span>Bu Örnekle Dene</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          <p className="text-xs" style={{ color: 'var(--sk-dim)' }}>
            Tüm tarama cihazınızda yapılır; metinler dış sunucuya gönderilmez.
          </p>
        </div>
      </section>
    );
  }

  const trap = result.trapScore || { score: 0, level: 'safe', label: 'Güvenli', breakdown: [] };
  const trapColor =
    trap.level === 'high'
      ? 'var(--sk-red)'
      : trap.level === 'medium'
      ? 'var(--sk-amber)'
      : 'var(--sk-green)';
  const trapBg =
    trap.level === 'high'
      ? 'var(--sk-red-bg)'
      : trap.level === 'medium'
      ? 'var(--sk-amber-bg)'
      : 'var(--sk-green-bg)';

  const protectiveClauses = result.protectiveClauses || [];
  const vagueExpressions = result.vagueExpressions || [];
  const forensics = result.forensics || {
    contradictions: [],
    obligationBalance: null,
    hiddenFeeSignals: [],
  };
  const hasForensicAlerts =
    forensics.contradictions.length > 0 ||
    forensics.hiddenFeeSignals.length > 0 ||
    (forensics.obligationBalance &&
      (forensics.obligationBalance.balanceLevel !== 'balanced' ||
        forensics.obligationBalance.undefinedTermCount > 0));

  const hasQuestions = result.questions && result.questions.length > 0;
  const messagePack = hasQuestions ? formatMessagePack(result) : [];
  const impact = result.impactSummary;

  const handleJumpToQuestions = () => {
    setExportOpen(false);
    setRightTab('overview');
    requestAnimationFrame(() => {
      const el = document.getElementById('questions-section');
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  const handleCopyToneFromBar = async (tone) => {
    try {
      const textOut = redactedSharing ? redactSensitiveText(tone.text).text : tone.text;
      await navigator.clipboard.writeText(textOut);
      setCopiedPackId(tone.id);
      setTimeout(() => {
        setCopiedPackId(null);
        setPackOpen(false);
      }, 1100);
    } catch {
      // Sessiz geç
    }
  };

  const openSavePopover = () => {
    setExportOpen(false);
    setPackOpen(false);
    setSaveTag(inferDefaultVaultTag(result.contractType?.id));
    setSaveTitle(`${result.contractType?.label || 'Belge'} İncelemesi`);
    setSaveOpen((prev) => !prev);
  };

  const confirmSaveToVault = (e) => {
    e.preventDefault();
    onSaveToVault?.({ title: saveTitle, tag: saveTag });
    setSaveOpen(false);
    setSavedFeedback(true);
    setTimeout(() => setSavedFeedback(false), 2000);
  };

  const activeTab = presentationMode ? 'overview' : rightTab;
  const hasPriorityTrigger =
    findingsList.length > 0 &&
    (Object.keys(decisionMap).length > 0 || findingsList.some((f) => f.isRedLine));

  return (
    <section
      className="w-full lg:w-[55%] lg:h-full lg:overflow-y-auto px-4 lg:px-6 pt-4 pb-14 space-y-4"
      style={{ backgroundColor: 'var(--sk-bg)' }}
    >
      {/* Yapışkan Özet Çubuğu */}
      <div
        className="sticky top-0 z-20 px-4 py-2.5 rounded-xl backdrop-blur-md flex items-center justify-between gap-3 flex-wrap"
        style={{
          backgroundColor: 'var(--sk-surface)',
          border: 'var(--sk-border-w) solid var(--sk-border)',
        }}
      >
        <div className="flex items-center gap-2.5 text-xs min-w-0">
          <button
            type="button"
            onClick={() => !presentationMode && setShowScoreBreakdown((prev) => !prev)}
            title="Puan dağılımını göster/gizle"
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-mono-tabular font-semibold cursor-pointer shrink-0"
            style={{ backgroundColor: trapBg, color: trapColor }}
          >
            <Gauge className="w-3.5 h-3.5" />
            <span>
              {trap.score}/100 · {trap.label}
            </span>
          </button>

          {!presentationMode && (
            <span
              className="text-xs font-mono-tabular truncate"
              style={{ color: 'var(--sk-muted)' }}
            >
              {result.redCount} Kırmızı · {result.yellowCount} Sarı
            </span>
          )}

          {redactedSharing && !presentationMode && (
            <span
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-medium shrink-0"
              style={{ backgroundColor: 'var(--sk-green-bg)', color: 'var(--sk-green)' }}
            >
              <EyeOff className="w-3 h-3" />
              Sansür Açık
            </span>
          )}
        </div>

        {!presentationMode && (
          <div className="flex items-center gap-1.5 shrink-0 relative">
            {/* 3 Tonlu Mesaj Paketi */}
            {messagePack.length > 0 && (
              <div className="relative" ref={packMenuRef}>
                <button
                  type="button"
                  onClick={() => {
                    setExportOpen(false);
                    setSaveOpen(false);
                    setPackOpen((prev) => !prev);
                  }}
                  aria-expanded={packOpen}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium sk-btn-primary cursor-pointer whitespace-nowrap"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>İtiraz Mesajı</span>
                  <ChevronDown className="w-3 h-3" />
                </button>

                {packOpen && (
                  <div
                    className="absolute right-0 top-full mt-1.5 z-30 w-64 rounded-xl p-1.5 shadow-2xl space-y-1 animate-slide-down"
                    style={{
                      backgroundColor: 'var(--sk-surface)',
                      border: 'var(--sk-border-w) solid var(--sk-border)',
                    }}
                  >
                    <div
                      className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider"
                      style={{ color: 'var(--sk-dim)' }}
                    >
                      Üslup Seç ve Kopyala {redactedSharing ? '(Sansürlü)' : ''}
                    </div>
                    {messagePack.map((tone) => {
                      const copied = copiedPackId === tone.id;
                      return (
                        <button
                          key={tone.id}
                          type="button"
                          onClick={() => handleCopyToneFromBar(tone)}
                          className="w-full px-2.5 py-2 rounded-lg text-left flex items-center justify-between gap-2 text-xs cursor-pointer transition-colors"
                          style={{
                            backgroundColor: copied ? 'var(--sk-green-bg)' : 'var(--sk-surface-2)',
                            color: copied ? 'var(--sk-green)' : 'var(--sk-text)',
                          }}
                        >
                          <div className="min-w-0">
                            <div className="font-medium truncate">{tone.title}</div>
                            <div className="text-[10.5px]" style={{ color: 'var(--sk-muted)' }}>
                              {tone.channel}
                            </div>
                          </div>
                          {copied ? (
                            <Check className="w-3.5 h-3.5 shrink-0" />
                          ) : (
                            <Copy className="w-3.5 h-3.5 shrink-0 opacity-70" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={openSavePopover}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium sk-btn-ghost cursor-pointer whitespace-nowrap"
              style={
                savedFeedback
                  ? { backgroundColor: 'var(--sk-green-bg)', color: 'var(--sk-green)' }
                  : undefined
              }
            >
              {savedFeedback ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  Kaydedildi
                </>
              ) : (
                <>
                  <BookmarkPlus className="w-3.5 h-3.5" style={{ color: 'var(--sk-green)' }} />
                  Kasaya Ekle
                </>
              )}
            </button>

            {/* Dışa Aktar Menüsü */}
            <div className="relative" ref={exportMenuRef}>
              <button
                type="button"
                onClick={() => {
                  setSaveOpen(false);
                  setPackOpen(false);
                  setExportOpen((prev) => !prev);
                }}
                aria-expanded={exportOpen}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium sk-btn-ghost cursor-pointer whitespace-nowrap"
              >
                <MoreHorizontal className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Paylaş / İndir</span>
                <ChevronDown className="w-3 h-3" />
              </button>

              {exportOpen && (
                <div
                  className="absolute right-0 top-full mt-1.5 z-30 w-64 rounded-xl p-1.5 shadow-2xl space-y-1 animate-slide-down"
                  style={{
                    backgroundColor: 'var(--sk-surface)',
                    border: 'var(--sk-border-w) solid var(--sk-border)',
                  }}
                >
                  {/* Sansürlü Paylaşım Anahtarı */}
                  <button
                    type="button"
                    onClick={() => onToggleRedactedSharing?.()}
                    className="w-full px-3 py-2 rounded-lg text-xs text-left flex items-center justify-between gap-2 cursor-pointer transition-colors"
                    style={{
                      backgroundColor: redactedSharing ? 'var(--sk-green-bg)' : 'var(--sk-surface-2)',
                      color: redactedSharing ? 'var(--sk-green)' : 'var(--sk-text)',
                    }}
                  >
                    <span className="inline-flex items-center gap-2">
                      <EyeOff className="w-3.5 h-3.5" />
                      <span>Sansürlü Paylaşım (TCKN/IBAN)</span>
                    </span>
                    <span className="text-[10px] font-semibold uppercase">
                      {redactedSharing ? 'AÇIK' : 'KAPALI'}
                    </span>
                  </button>

                  <div className="h-px my-1" style={{ backgroundColor: 'var(--sk-border)' }} />

                  <button
                    type="button"
                    onClick={() => {
                      setExportOpen(false);
                      onOpenSignShield?.('png');
                    }}
                    className="w-full px-3 py-2 rounded-lg text-xs text-left flex items-center gap-2 cursor-pointer transition-colors"
                    style={{ color: 'var(--sk-text)' }}
                  >
                    <ShieldCheck className="w-3.5 h-3.5" style={{ color: 'var(--sk-green)' }} />
                    <span>60 Saniye Kalkanı ile İndir</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onDownloadPng?.();
                      setExportOpen(false);
                    }}
                    className="w-full px-3 py-2 rounded-lg text-xs text-left flex items-center gap-2 cursor-pointer transition-colors"
                    style={{ color: 'var(--sk-text)' }}
                  >
                    <ImageDown className="w-3.5 h-3.5" style={{ color: 'var(--sk-green)' }} />
                    <span>Tek Sayfa PNG Özet Kartı</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onCopyReport?.();
                      setExportOpen(false);
                    }}
                    className="w-full px-3 py-2 rounded-lg text-xs text-left flex items-center gap-2 cursor-pointer transition-colors"
                    style={{ color: 'var(--sk-text)' }}
                  >
                    {reportCopied ? (
                      <Check className="w-3.5 h-3.5" style={{ color: 'var(--sk-green)' }} />
                    ) : (
                      <Copy className="w-3.5 h-3.5" style={{ color: 'var(--sk-accent-soft)' }} />
                    )}
                    <span>{reportCopied ? 'Rapor Kopyalandı' : 'Özet Raporu Kopyala'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onDownloadMarkdown?.();
                      setExportOpen(false);
                    }}
                    className="w-full px-3 py-2 rounded-lg text-xs text-left flex items-center gap-2 cursor-pointer transition-colors"
                    style={{ color: 'var(--sk-text)' }}
                  >
                    <Download className="w-3.5 h-3.5" style={{ color: 'var(--sk-accent-soft)' }} />
                    <span>Detaylı Rapor İndir (.md)</span>
                  </button>

                  {hasQuestions && (
                    <button
                      type="button"
                      onClick={handleJumpToQuestions}
                      className="w-full px-3 py-2 rounded-lg text-xs text-left flex items-center gap-2 cursor-pointer transition-colors"
                      style={{ color: 'var(--sk-text)' }}
                    >
                      <ArrowDown className="w-3.5 h-3.5" style={{ color: 'var(--sk-muted)' }} />
                      <span>Sorulacak Sorulara Git</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            {saveOpen && (
              <form
                onSubmit={confirmSaveToVault}
                className="absolute right-0 top-full mt-2 z-30 w-64 sk-surface p-3 shadow-2xl space-y-2.5 animate-slide-down"
              >
                <div className="text-xs font-semibold" style={{ color: 'var(--sk-text-strong)' }}>
                  Kişisel Kasaya Kaydet
                </div>
                <input
                  type="text"
                  value={saveTitle}
                  onChange={(e) => setSaveTitle(e.target.value)}
                  placeholder="Belge adı..."
                  className="w-full px-2.5 py-1.5 rounded-md border text-xs focus:outline-none"
                  style={{
                    backgroundColor: 'var(--sk-bg)',
                    borderColor: 'var(--sk-border)',
                    color: 'var(--sk-text-strong)',
                  }}
                />
                <div className="flex flex-wrap gap-1">
                  {VAULT_TAGS.map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setSaveTag(t)}
                      className="px-2 py-0.5 rounded-full text-[11px] border cursor-pointer"
                      style={{
                        backgroundColor: saveTag === t ? 'var(--sk-hover)' : 'transparent',
                        borderColor: saveTag === t ? 'var(--sk-accent-soft)' : 'var(--sk-border)',
                        color: saveTag === t ? 'var(--sk-text-strong)' : 'var(--sk-muted)',
                      }}
                    >
                      {t}
                    </button>
                  ))}
                </div>
                <div className="flex justify-end gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setSaveOpen(false)}
                    className="px-2.5 py-1 text-xs sk-btn-ghost cursor-pointer"
                  >
                    Vazgeç
                  </button>
                  <button
                    type="submit"
                    className="px-2.5 py-1 text-xs font-medium sk-btn-primary cursor-pointer"
                  >
                    Kaydet
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
      </div>

      {/* Özet Rakam Şeridi (3 ayrı kutu yerine ince ayraçlı tek düz satır) */}
      {impact && (
        <div
          className="grid grid-cols-1 sm:grid-cols-3 sm:divide-x border-t border-b"
          style={{ borderColor: 'var(--sk-border)' }}
        >
          {[
            { ...impact.year1Total, color: 'var(--sk-text-strong)' },
            { ...impact.worstCase, color: 'var(--sk-red)' },
            { ...impact.trapRatio, color: trapColor },
          ].map((card, i) => (
            <div
              key={card.label}
              className={`py-3 min-w-0 space-y-0.5 ${i === 0 ? 'sm:pr-4' : i === 1 ? 'sm:px-4' : 'sm:pl-4'}`}
            >
              <div
                className="text-[11px] font-medium truncate"
                style={{ color: 'var(--sk-dim)' }}
              >
                {card.label}
              </div>
              <div
                title={card.value}
                className="text-[15px] font-mono-tabular font-semibold truncate"
                style={{ color: card.color }}
              >
                {card.value}
              </div>
              <div className="text-xs truncate" style={{ color: 'var(--sk-muted)' }}>
                {card.sub}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Puan Kırılımı */}
      {!presentationMode && showScoreBreakdown && (
        <div
          className="rounded-xl p-4 space-y-2.5 animate-slide-down"
          style={{ backgroundColor: 'var(--sk-surface)' }}
        >
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium" style={{ color: 'var(--sk-text-strong)' }}>
              Risk Puanı Dağılımı ({result.contractType?.label} · {activeProfile.shortLabel})
            </span>
            <span className="font-mono-tabular font-semibold" style={{ color: trapColor }}>
              {trap.score} / 100
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {trap.breakdown.map((b) => (
              <div
                key={b.id}
                className="px-2.5 py-1.5 rounded-lg flex items-center justify-between gap-2 text-xs"
                style={{ backgroundColor: 'var(--sk-surface-2)' }}
              >
                <span className="truncate" style={{ color: 'var(--sk-muted)' }}>
                  {b.label}
                </span>
                <span
                  className="font-mono-tabular font-semibold shrink-0"
                  style={{ color: b.points > 0 ? trapColor : 'var(--sk-dim)' }}
                >
                  +{b.points}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 4 Sade Sekme (Sıfır Jargon) */}
      {!presentationMode && (
        <div
          className="flex items-center gap-1 border-b pb-2 overflow-x-auto"
          style={{ borderColor: 'var(--sk-border)' }}
        >
          {[
            { id: 'overview', label: `Neye Dikkat Etmeli? (${findingsList.length})`, icon: Shield },
            { id: 'vague', label: `Belirsiz İfadeler (${vagueExpressions.length})`, icon: SearchCheck },
            { id: 'privacy', label: 'Veri & İzinler', icon: Cookie },
            { id: 'simulator', label: 'Hesapla & Senaryo', icon: Calculator },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setRightTab(tab.id)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
                style={{
                  backgroundColor: active ? 'var(--sk-surface)' : 'transparent',
                  color: active ? 'var(--sk-text-strong)' : 'var(--sk-muted)',
                }}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>
      )}

      {/* SEKME 1: NEYE DİKKAT ETMELİ? */}
      {activeTab === 'overview' && (
        <div className="space-y-5">
          {/* Adli Belge Bulguları (Çelişkiler, Gizli Ücretler, Tek Taraflı Dil Dengesi) */}
          {!presentationMode && hasForensicAlerts && (
            <div
              className="rounded-xl p-4 space-y-3"
              style={{
                backgroundColor: 'var(--sk-surface)',
                border: 'var(--sk-border-w) solid var(--sk-border)',
              }}
            >
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <Scale className="w-4 h-4" style={{ color: 'var(--sk-amber)' }} />
                  <span className="text-xs font-semibold" style={{ color: 'var(--sk-text-strong)' }}>
                    Belge Denge & Küçük Yazı Taraması
                  </span>
                </div>
                {forensics.obligationBalance && (
                  <span
                    className="px-2 py-0.5 rounded-full text-[11px] font-medium"
                    style={{
                      backgroundColor:
                        forensics.obligationBalance.balanceLevel === 'heavy'
                          ? 'var(--sk-red-bg)'
                          : forensics.obligationBalance.balanceLevel === 'tilted'
                          ? 'var(--sk-amber-bg)'
                          : 'var(--sk-green-bg)',
                      color:
                        forensics.obligationBalance.balanceLevel === 'heavy'
                          ? 'var(--sk-red)'
                          : forensics.obligationBalance.balanceLevel === 'tilted'
                          ? 'var(--sk-amber)'
                          : 'var(--sk-green)',
                    }}
                  >
                    {forensics.obligationBalance.balanceLabel}
                    {forensics.obligationBalance.undefinedTermCount > 0
                      ? ` · ${forensics.obligationBalance.undefinedTermCount} tanımsız atıf`
                      : ''}
                  </span>
                )}
              </div>

              {/* Çelişki Uyarıları */}
              {forensics.contradictions.length > 0 && (
                <div className="space-y-1.5">
                  {forensics.contradictions.map((c) => (
                    <div
                      key={c.id}
                      className="p-2.5 rounded-lg flex items-start gap-2 text-xs"
                      style={{ backgroundColor: 'var(--sk-red-bg)', color: 'var(--sk-text-strong)' }}
                    >
                      <AlertTriangle
                        className="w-4 h-4 shrink-0 mt-0.5"
                        style={{ color: 'var(--sk-red)' }}
                      />
                      <div className="space-y-0.5">
                        <div className="font-semibold" style={{ color: 'var(--sk-red)' }}>
                          {c.title}
                        </div>
                        <p className="leading-relaxed">{c.detail}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Gizli Ücret / Yetki / Küçük Yazı Etiketleri */}
              {forensics.hiddenFeeSignals.length > 0 && (
                <div className="flex items-center gap-1.5 flex-wrap">
                  {forensics.hiddenFeeSignals.map((sig) => (
                    <span
                      key={sig.id}
                      title={`Belgede geçen ifade: "${sig.matchedPhrase}"`}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium"
                      style={{
                        backgroundColor: 'var(--sk-amber-bg)',
                        color: 'var(--sk-amber)',
                      }}
                    >
                      <span>{sig.group}:</span>
                      <strong style={{ color: 'var(--sk-text-strong)' }}>{sig.label}</strong>
                    </span>
                  ))}
                </div>
              )}

              {/* Tanımsız Atıflar */}
              {forensics.obligationBalance?.undefinedTerms?.length > 0 && (
                <div className="text-xs" style={{ color: 'var(--sk-muted)' }}>
                  Metinde açıklaması verilmeyen dış atıflar:{' '}
                  <span style={{ color: 'var(--sk-text)' }}>
                    {forensics.obligationBalance.undefinedTerms.map((t) => `“${t.phrase}”`).join(', ')}
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Madde Önceliklendirme Matrisi ("Önce Şu Maddeleri Değiştir") */}
          {!presentationMode && hasPriorityTrigger && (
            <div
              className="rounded-xl overflow-hidden"
              style={{
                backgroundColor: 'var(--sk-surface)',
                border: 'var(--sk-border-w) solid var(--sk-border)',
              }}
            >
              <button
                type="button"
                onClick={() => setShowPriorityMatrix((p) => !p)}
                aria-expanded={showPriorityMatrix}
                className="w-full px-4 py-3 flex items-center justify-between gap-2 text-left cursor-pointer"
              >
                <div className="flex items-center gap-2">
                  <ListOrdered className="w-4 h-4" style={{ color: 'var(--sk-accent-soft)' }} />
                  <span className="text-xs font-semibold" style={{ color: 'var(--sk-text-strong)' }}>
                    Önce Şu Maddeleri Değiştir (Öncelik Sırası)
                  </span>
                </div>
                <ChevronDown
                  className={`w-4 h-4 transition-transform ${showPriorityMatrix ? 'rotate-180' : ''}`}
                  style={{ color: 'var(--sk-muted)' }}
                />
              </button>

              {showPriorityMatrix && (
                <div
                  className="px-4 pb-3.5 pt-1 space-y-2 border-t animate-slide-down"
                  style={{ borderColor: 'var(--sk-border)' }}
                >
                  {priorityMatrix.slice(0, 5).map((item) => {
                    const pColor =
                      item.priorityLevel === 'urgent'
                        ? 'var(--sk-red)'
                        : item.priorityLevel === 'high'
                        ? 'var(--sk-amber)'
                        : item.priorityLevel === 'low'
                        ? 'var(--sk-green)'
                        : 'var(--sk-accent-soft)';
                    return (
                      <button
                        key={item.findingId}
                        type="button"
                        onClick={() => onFocusFinding?.(item.findingId)}
                        className="w-full p-2.5 rounded-lg text-left flex items-start gap-2.5 cursor-pointer transition-colors"
                        style={{ backgroundColor: 'var(--sk-surface-2)' }}
                      >
                        <span
                          className="w-5 h-5 rounded-full shrink-0 inline-flex items-center justify-center text-[11px] font-bold font-mono-tabular"
                          style={{ backgroundColor: pColor, color: '#ffffff' }}
                        >
                          {item.rank}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-semibold truncate" style={{ color: 'var(--sk-text-strong)' }}>
                              {item.categoryLabel} · Satır {item.lineNumber}
                            </span>
                            <span className="text-[11px] shrink-0" style={{ color: pColor }}>
                              {item.actionLabel}
                            </span>
                          </div>
                          <p className="text-xs truncate mt-0.5" style={{ color: 'var(--sk-muted)' }}>
                            {item.plainTurkish}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {!presentationMode && result.permissionMatrix && (
            <div
              className="rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-3 flex-wrap"
              style={{ backgroundColor: 'var(--sk-surface)' }}
            >
              <span className="text-xs font-medium" style={{ color: 'var(--sk-muted)' }}>
                İzin Özeti
              </span>
              <div className="flex items-center gap-1.5 flex-wrap">
                {result.permissionMatrix.map((perm) => {
                  const active = Boolean(perm.findingId);
                  return (
                    <button
                      key={perm.id}
                      type="button"
                      disabled={!active}
                      onClick={() => active && onFocusFinding?.(perm.findingId)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer disabled:cursor-default"
                      style={{
                        backgroundColor: active ? 'var(--sk-red-bg)' : 'var(--sk-surface-2)',
                        color: active ? 'var(--sk-red)' : 'var(--sk-dim)',
                      }}
                    >
                      <span
                        className="w-1.5 h-1.5 rounded-full"
                        style={{ backgroundColor: active ? 'var(--sk-red)' : 'var(--sk-dim)' }}
                      />
                      {perm.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* KIRMIZI & SARI MADDELER */}
          <section className="space-y-3.5">
            {findingsList.length === 0 ? (
              <div
                className="rounded-xl p-5 flex items-start gap-3"
                style={{ backgroundColor: 'var(--sk-surface)' }}
              >
                <ShieldCheck
                  className="w-5 h-5 shrink-0 mt-0.5"
                  style={{ color: 'var(--sk-green)' }}
                />
                <div className="space-y-1">
                  <h3 className="text-sm font-semibold" style={{ color: 'var(--sk-green)' }}>
                    Riskli veya tuzak madde tespit edilmedi
                  </h3>
                  <p className="text-xs leading-relaxed" style={{ color: 'var(--sk-muted)' }}>
                    Tek taraflı yetki, ağır ceza, gizli yenileme veya izinsiz veri paylaşımı
                    yükümlülüğüne rastlanmadı.
                  </p>
                </div>
              </div>
            ) : (
              <div className="flex flex-col" style={{ gap: 'var(--sk-gap)' }}>
                {findingsList.map((finding) => (
                  <RiskCard
                    key={finding.id}
                    finding={finding}
                    isFocused={focusedFindingId === finding.id}
                    isKeyboardActive={keyboardFindingId === finding.id}
                    onLocateEvidence={onLocateEvidence}
                    decision={decisionMap[finding.id] || null}
                    onChangeDecision={onChangeDecision}
                    presentationMode={presentationMode}
                  />
                ))}
              </div>
            )}
          </section>

          {!presentationMode && (
            <>
              {protectiveClauses.length > 0 && (
                <section className="space-y-3.5">
                  <h2
                    className="text-xs font-semibold uppercase tracking-wider"
                    style={{ color: 'var(--sk-green)' }}
                  >
                    Sizi Koruyan Maddeler ({protectiveClauses.length})
                  </h2>
                  <div className="flex flex-col" style={{ gap: 'var(--sk-gap)' }}>
                    {protectiveClauses.map((clause) => (
                      <RiskCard
                        key={clause.id}
                        finding={clause}
                        isFocused={focusedFindingId === clause.id}
                        onLocateEvidence={onLocateEvidence}
                      />
                    ))}
                  </div>
                </section>
              )}

              <MoneyDateGrid moneyAndDates={result.moneyAndDates} />
              <CancellationCalculatorCard result={result} />
              <MissingProtectionsCard items={result.missingProtections} />
              <PreSignChecklist
                contractType={result.contractType}
                decisionSummary={decisionSummary}
                notesMap={checklistNotes}
                onSaveNote={onSaveChecklistNote}
              />

              <div id="questions-section" className="scroll-mt-16">
                <QuestionsSection questions={result.questions} result={result} />
              </div>
            </>
          )}
        </div>
      )}

      {/* SEKME 2: BELİRSİZ İFADELER */}
      {activeTab === 'vague' && (
        <section className="space-y-3.5">
          {vagueExpressions.length === 0 ? (
            <div
              className="rounded-xl p-5 flex items-start gap-3"
              style={{ backgroundColor: 'var(--sk-surface)' }}
            >
              <ShieldCheck className="w-5 h-5 shrink-0" style={{ color: 'var(--sk-green)' }} />
              <div className="text-sm leading-relaxed" style={{ color: 'var(--sk-muted)' }}>
                Bu belgede ucu açık, yoruma bağlı belirsiz ifade tespit edilmedi.
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {vagueExpressions.map((v) => (
                <article
                  key={v.id}
                  className="rounded-xl p-4 space-y-2.5"
                  style={{ backgroundColor: 'var(--sk-surface)' }}
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span
                      className="px-2.5 py-0.5 rounded-md text-xs font-medium"
                      style={{ backgroundColor: 'var(--sk-amber-bg)', color: 'var(--sk-amber)' }}
                    >
                      “{v.phrase}”
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onLocateEvidence?.({ lineNumber: v.lineNumber, start: v.start })
                      }
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 text-xs font-mono-tabular cursor-pointer"
                      style={{ color: 'var(--sk-muted)' }}
                    >
                      <Crosshair className="w-3 h-3" style={{ color: 'var(--sk-accent-soft)' }} />
                      Satır {v.lineNumber}
                    </button>
                  </div>

                  <p
                    className="text-xs pl-3 border-l-2 line-clamp-2"
                    style={{ borderColor: 'var(--sk-amber)', color: 'var(--sk-muted)' }}
                  >
                    “{v.originalSentence}”
                  </p>

                  <div className="text-[13px] space-y-1.5 leading-relaxed">
                    <p style={{ color: 'var(--sk-text-strong)' }}>{v.whyRisky}</p>
                    <p style={{ color: 'var(--sk-green)' }}>Öneri: {v.suggestion}</p>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {/* SEKME 3: VERİ & İZİNLER */}
      {activeTab === 'privacy' && result.cookiePrivacyBreakdown && (
        <section className="space-y-3">
          {[
            {
              title: '1. Hangi veriniz toplanıyor?',
              items: result.cookiePrivacyBreakdown.collected,
              tone: 'var(--sk-accent-soft)',
            },
            {
              title: '2. Kiminle paylaşılıyor?',
              items: result.cookiePrivacyBreakdown.sharedWith,
              tone: 'var(--sk-red)',
            },
            {
              title: '3. İptal ve silme adımı nasıl?',
              items: result.cookiePrivacyBreakdown.deletionSteps,
              tone: 'var(--sk-amber)',
            },
          ].map((block) => (
            <div
              key={block.title}
              className="rounded-xl p-4 space-y-2.5"
              style={{ backgroundColor: 'var(--sk-surface)' }}
            >
              <h3 className="text-sm font-semibold" style={{ color: block.tone }}>
                {block.title}
              </h3>
              <ul className="space-y-2">
                {block.items.map((line, i) => (
                  <li
                    key={i}
                    className="text-[13px] flex items-start gap-2.5 leading-relaxed"
                    style={{ color: 'var(--sk-text)' }}
                  >
                    <span
                      className="w-1.5 h-1.5 rounded-full shrink-0 mt-2"
                      style={{ backgroundColor: block.tone }}
                    />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      )}

      {/* SEKME 4: HESAPLA & SENARYO (Kabul Simülatörü + İnteraktif Finans Simülatörü) */}
      {activeTab === 'simulator' && (
        <div className="space-y-5">
          <FinanceSimulatorPanel result={result} />
          <AcceptanceSimulator result={result} />
        </div>
      )}
    </section>
  );
}
