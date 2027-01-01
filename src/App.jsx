import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Header from './components/Header';
import LeftPanel from './components/LeftPanel';
import RightPanel from './components/RightPanel';
import DiffComparePanel from './components/DiffComparePanel';
import ThemeCustomizer from './components/ThemeCustomizer';
import VaultDrawer from './components/VaultDrawer';
import CommandPalette from './components/CommandPalette';
import SignShieldModal from './components/SignShieldModal';
import {
  analyzeContract,
  formatReportText,
  formatMarkdownReport,
} from './engine/analyzer';
import { loadActiveRulePack } from './engine/rulePack';
import {
  applyThemeToDocument,
  loadThemeFromStorage,
  normalizeThemeConfig,
  saveThemeToStorage,
  switchThemeMode,
} from './utils/themeEngine';
import {
  createVaultEntry,
  loadMonthlyBudgetLimit,
  loadVaultItems,
  saveMonthlyBudgetLimit,
  saveVaultItems,
} from './utils/vaultStorage';
import {
  computeDocumentKey,
  loadChecklistNotes,
  loadDocumentDecisions,
  saveChecklistNote,
  saveDocumentDecisions,
  summarizeDecisions,
} from './utils/decisionStorage';
import {
  applyRedLinesToFindings,
  loadRedLineRules,
  saveRedLineRules,
} from './utils/redLineRules';
import { redactSensitiveText } from './utils/redaction';
import { renderSummaryCardPng } from './utils/pngSummaryCard';

/**
 * SözlükKalkanı — Deterministik Karar & Koruma Platformu
 * - Yeni geometrik marka kimliği + Siyah/Beyaz & Disleksi Erişilebilirlik Teması
 * - 4 Alan Profili + Adli Analiz (Çelişkiler, Gizli Ücret, Çok Dilli Kurallar)
 * - 3 Kademeli Pazarlık Masası + İnteraktif Finans Simülatörü + 60 Saniye Kalkanı
 * - Sansürlü Paylaşım + Aile Kırmızı Çizgileri + Şifreli Kasa (AES-GCM)
 * - Klavye Kısayolları: Ctrl+K, J/K, 1/2/3
 */
export default function App() {
  const [theme, setTheme] = useState(() => loadThemeFromStorage());
  const [themeDrawerOpen, setThemeDrawerOpen] = useState(false);

  const [rulePack, setRulePack] = useState(() => loadActiveRulePack());
  const [redLineRules, setRedLineRules] = useState(() => loadRedLineRules());
  const [vaultItems, setVaultItems] = useState(() => loadVaultItems());
  const [monthlyBudgetLimit, setMonthlyBudgetLimit] = useState(() => loadMonthlyBudgetLimit());
  const [vaultDrawerOpen, setVaultDrawerOpen] = useState(false);

  const [domainProfileId, setDomainProfileId] = useState('contract_rent');
  const [compareMode, setCompareMode] = useState(false);
  const [presentationMode, setPresentationMode] = useState(false);
  const [spotlightMode, setSpotlightMode] = useState(false);
  const [redactedSharing, setRedactedSharing] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [signShieldAction, setSignShieldAction] = useState(null); // null | 'png' | 'md'

  const [text, setText] = useState('');
  const [activeScenarioId, setActiveScenarioId] = useState(null);
  const [result, setResult] = useState(null);
  const [viewMode, setViewMode] = useState('edit'); // 'edit' | 'preview' | 'ocr'
  const [reportCopied, setReportCopied] = useState(false);

  const [decisionMap, setDecisionMap] = useState({});
  const [checklistNotes, setChecklistNotes] = useState({});

  const [focusedFindingId, setFocusedFindingId] = useState(null);
  const [keyboardIndex, setKeyboardIndex] = useState(-1);
  const [focusedEvidence, setFocusedEvidence] = useState(null);
  const focusTimerRef = useRef(null);
  const evidenceTimerRef = useRef(null);

  const docKey = useMemo(() => (text.trim().length >= 15 ? computeDocumentKey(text) : null), [text]);

  useEffect(() => {
    applyThemeToDocument(theme);
    saveThemeToStorage(theme);
  }, [theme]);

  useEffect(() => {
    saveRedLineRules(redLineRules);
  }, [redLineRules]);

  useEffect(() => {
    if (text.trim().length >= 15) {
      setResult(analyzeContract(text, rulePack, domainProfileId));
    }
  }, [rulePack, domainProfileId]);

  useEffect(() => {
    if (!docKey) {
      setDecisionMap({});
      setChecklistNotes({});
      setKeyboardIndex(-1);
      return;
    }
    setDecisionMap(loadDocumentDecisions(docKey));
    setChecklistNotes(loadChecklistNotes(docKey));
    setKeyboardIndex(-1);
  }, [docKey]);

  const orderedFindings = useMemo(() => {
    if (!result || result.isEmpty) return [];
    return applyRedLinesToFindings(result.findings, redLineRules);
  }, [result, redLineRules]);

  const decisionSummary = useMemo(
    () => summarizeDecisions(orderedFindings, decisionMap),
    [orderedFindings, decisionMap]
  );

  const keyboardFindingId =
    keyboardIndex >= 0 && keyboardIndex < orderedFindings.length
      ? orderedFindings[keyboardIndex].id
      : null;

  const handleChangeDecision = useCallback(
    (findingId, nextDecision) => {
      if (!docKey) return;
      setDecisionMap((prev) => {
        const next = { ...prev };
        if (!nextDecision) delete next[findingId];
        else next[findingId] = nextDecision;
        saveDocumentDecisions(docKey, next);
        return next;
      });
    },
    [docKey]
  );

  const handleSaveChecklistNote = (itemIdx, noteText) => {
    if (!docKey) return;
    const updated = saveChecklistNote(docKey, itemIdx, noteText);
    if (updated) setChecklistNotes(updated);
  };

  const handleFocusFinding = useCallback((findingId) => {
    if (!findingId) return;
    setFocusedFindingId(findingId);

    requestAnimationFrame(() => {
      const el = document.querySelector(`[data-finding-id="${findingId}"]`);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });

    if (focusTimerRef.current) clearTimeout(focusTimerRef.current);
    focusTimerRef.current = setTimeout(() => {
      setFocusedFindingId((curr) => (curr === findingId ? null : curr));
    }, 1500);
  }, []);

  const handleLocateEvidence = ({ findingId, lineNumber, start }) => {
    if (!lineNumber && start === undefined) return;
    setViewMode('preview');
    setFocusedEvidence({ findingId, lineNumber, start });

    requestAnimationFrame(() => {
      setTimeout(() => {
        const markEl =
          (findingId && document.querySelector(`[data-evidence-finding="${findingId}"]`)) ||
          (lineNumber && document.querySelector(`[data-line-number="${lineNumber}"]`));
        if (markEl) markEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 40);
    });

    if (evidenceTimerRef.current) clearTimeout(evidenceTimerRef.current);
    evidenceTimerRef.current = setTimeout(() => {
      setFocusedEvidence(null);
    }, 1800);
  };

  // Global Klavye Kısayolları: Ctrl+K (Komut Paleti), J/K (Kart Gezintisi), 1/2/3 (Karar Etiketi)
  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen((prev) => !prev);
        return;
      }

      if (commandPaletteOpen || themeDrawerOpen || vaultDrawerOpen || signShieldAction) {
        return;
      }

      const tag = (e.target?.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.target?.isContentEditable) {
        return;
      }

      if (orderedFindings.length === 0) return;

      const key = e.key.toLowerCase();
      if (key === 'j') {
        e.preventDefault();
        const nextIdx = keyboardIndex < orderedFindings.length - 1 ? keyboardIndex + 1 : 0;
        setKeyboardIndex(nextIdx);
        handleFocusFinding(orderedFindings[nextIdx].id);
      } else if (key === 'k') {
        e.preventDefault();
        const prevIdx = keyboardIndex > 0 ? keyboardIndex - 1 : orderedFindings.length - 1;
        setKeyboardIndex(prevIdx);
        handleFocusFinding(orderedFindings[prevIdx].id);
      } else if ((key === '1' || key === '2' || key === '3') && orderedFindings.length > 0) {
        const targetIdx = keyboardIndex >= 0 ? keyboardIndex : 0;
        const target = orderedFindings[targetIdx];
        if (!target) return;
        e.preventDefault();
        const mapByKey = { '1': 'accept', '2': 'negotiate', '3': 'reject' };
        const chosen = mapByKey[key];
        setKeyboardIndex(targetIdx);
        handleChangeDecision(target.id, decisionMap[target.id] === chosen ? null : chosen);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    commandPaletteOpen,
    themeDrawerOpen,
    vaultDrawerOpen,
    signShieldAction,
    orderedFindings,
    keyboardIndex,
    decisionMap,
    handleFocusFinding,
    handleChangeDecision,
  ]);

  const runAnalysis = (inputText, switchToPreview = false, profileOverride = domainProfileId) => {
    const trimmed = (inputText || '').trim();
    if (trimmed.length < 15) {
      setResult(null);
      if (viewMode === 'preview') setViewMode('edit');
      return;
    }
    const analysis = analyzeContract(inputText, rulePack, profileOverride);
    setResult(analysis);
    if (switchToPreview && !analysis.isEmpty) {
      setViewMode('preview');
    }
  };

  const handleSelectScenario = (scenario) => {
    setCompareMode(false);
    setText(scenario.text);
    setActiveScenarioId(scenario.id);
    const nextProf = scenario.profileId || domainProfileId;
    if (scenario.profileId) setDomainProfileId(scenario.profileId);
    runAnalysis(scenario.text, true, nextProf);
  };

  const handleTextChange = (newText, autoScan = false) => {
    setText(newText);
    setActiveScenarioId(null);

    if (!newText || newText.trim().length < 15) {
      setResult(null);
      if (viewMode === 'preview') setViewMode('edit');
      return;
    }

    if (autoScan) {
      runAnalysis(newText, true);
    }
  };

  const handleScan = () => {
    runAnalysis(text, true);
  };

  const handleGoHome = () => {
    setCompareMode(false);
    setPresentationMode(false);
    setText('');
    setActiveScenarioId(null);
    setResult(null);
    setViewMode('edit');
    setReportCopied(false);
    setKeyboardIndex(-1);
    setFocusedFindingId(null);
    setFocusedEvidence(null);
  };

  const handleClear = handleGoHome;

  const handleCopyReport = async () => {
    if (!result || result.isEmpty) return;
    const rawReport = formatReportText(result);
    const finalReport = redactedSharing ? redactSensitiveText(rawReport).text : rawReport;
    try {
      await navigator.clipboard.writeText(finalReport);
      setReportCopied(true);
      setTimeout(() => setReportCopied(false), 2200);
    } catch {
      // Sessiz geç
    }
  };

  const handleDownloadMarkdown = () => {
    if (!result || result.isEmpty) return;
    const rawMd = formatMarkdownReport(result);
    const finalMd = redactedSharing ? redactSensitiveText(rawMd).text : rawMd;
    const blob = new Blob([finalMd], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = redactedSharing
      ? 'lexdetectors-rapor-sansurlu.md'
      : 'lexdetectors-rapor.md';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleDownloadPng = async () => {
    if (!result || result.isEmpty) return;
    try {
      const blob = await renderSummaryCardPng(result, orderedFindings, theme.mode, {
        redact: redactedSharing,
      });
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `lexdetectors-ozet${redactedSharing ? '-sansurlu' : ''}-${new Date()
        .toISOString()
        .slice(0, 10)}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch {
      // Sessiz geç
    }
  };

  const handleSaveToVault = ({ title, tag }) => {
    if (!result || result.isEmpty) return;
    const entry = createVaultEntry({ title, tag, text, result });
    setVaultItems((prev) => {
      const next = [entry, ...prev].slice(0, 100);
      saveVaultItems(next);
      return next;
    });
  };

  const handleDeleteVaultItem = (id) => {
    setVaultItems((prev) => {
      const next = prev.filter((item) => item.id !== id);
      saveVaultItems(next);
      return next;
    });
  };

  const handleUpdateVaultStatus = (id, status) => {
    setVaultItems((prev) => {
      const next = prev.map((item) => (item.id === id ? { ...item, status } : item));
      saveVaultItems(next);
      return next;
    });
  };

  const handleLoadVaultItem = (item) => {
    setCompareMode(false);
    setText(item.text);
    setActiveScenarioId(null);
    runAnalysis(item.text, true);
  };

  const handleChangeMonthlyBudget = (limit) => {
    const saved = saveMonthlyBudgetLimit(limit);
    setMonthlyBudgetLimit(saved);
  };

  const handleRestoreEncryptedBackup = (payload) => {
    if (Array.isArray(payload?.vaultItems)) {
      setVaultItems(payload.vaultItems);
      saveVaultItems(payload.vaultItems);
    }
    if (Array.isArray(payload?.redLineRules)) {
      setRedLineRules(payload.redLineRules);
      saveRedLineRules(payload.redLineRules);
    }
    if (typeof payload?.monthlyBudgetLimit === 'number') {
      handleChangeMonthlyBudget(payload.monthlyBudgetLimit);
    }
    if (payload?.theme && typeof payload.theme === 'object') {
      setTheme(normalizeThemeConfig(payload.theme));
    }
  };

  const redLineHitCount = orderedFindings.filter((f) => f.isRedLine).length;

  return (
    <div className="min-h-screen lg:h-screen w-full lg:w-screen lg:overflow-hidden flex flex-col sk-app-bg">
      <Header
        onGoHome={handleGoHome}
        onClear={handleClear}
        themeMode={theme.mode}
        onToggleThemeMode={() =>
          setTheme((curr) => switchThemeMode(curr, curr.mode === 'dark' ? 'light' : 'dark'))
        }
        onOpenThemeDrawer={() => setThemeDrawerOpen(true)}
        onOpenVaultDrawer={() => setVaultDrawerOpen(true)}
        onOpenCommandPalette={() => setCommandPaletteOpen(true)}
        vaultCount={vaultItems.length}
        redLineCount={redLineRules.filter((r) => r.enabled).length}
        compareMode={compareMode}
        onToggleCompareMode={() => {
          setPresentationMode(false);
          setCompareMode((prev) => !prev);
        }}
        presentationMode={presentationMode}
        onTogglePresentationMode={() => {
          setCompareMode(false);
          setPresentationMode((prev) => !prev);
        }}
      />

      {compareMode && !presentationMode ? (
        <main className="flex-1 min-h-0 overflow-y-auto p-4 lg:p-6">
          <div className="max-w-5xl mx-auto sk-surface overflow-hidden">
            <DiffComparePanel currentText={text} />
          </div>
        </main>
      ) : (
        <main className="flex-1 min-h-0 flex flex-col lg:flex-row lg:overflow-hidden">
          <LeftPanel
            text={text}
            onTextChange={handleTextChange}
            domainProfileId={domainProfileId}
            onChangeDomainProfile={setDomainProfileId}
            activeScenarioId={activeScenarioId}
            onSelectScenario={handleSelectScenario}
            onScan={handleScan}
            result={result}
            viewMode={viewMode}
            onViewModeChange={setViewMode}
            onHighlightClick={handleFocusFinding}
            focusedEvidence={focusedEvidence}
            decisionMap={decisionMap}
            presentationMode={presentationMode}
            spotlightMode={spotlightMode}
            onToggleSpotlightMode={() => setSpotlightMode((p) => !p)}
          />

          <RightPanel
            result={result}
            orderedFindings={orderedFindings}
            domainProfileId={domainProfileId}
            onSelectScenario={handleSelectScenario}
            focusedFindingId={focusedFindingId}
            keyboardFindingId={keyboardFindingId}
            onFocusFinding={handleFocusFinding}
            onLocateEvidence={handleLocateEvidence}
            onSaveToVault={handleSaveToVault}
            onCopyReport={handleCopyReport}
            onDownloadMarkdown={handleDownloadMarkdown}
            onDownloadPng={handleDownloadPng}
            onOpenSignShield={(action) => setSignShieldAction(action || 'png')}
            redactedSharing={redactedSharing}
            onToggleRedactedSharing={() => setRedactedSharing((p) => !p)}
            reportCopied={reportCopied}
            decisionMap={decisionMap}
            decisionSummary={decisionSummary}
            onChangeDecision={handleChangeDecision}
            checklistNotes={checklistNotes}
            onSaveChecklistNote={handleSaveChecklistNote}
            presentationMode={presentationMode}
          />
        </main>
      )}

      <footer
        className="shrink-0 h-9 px-5 border-t flex items-center justify-between gap-4 text-[11.5px] overflow-hidden"
        style={{
          backgroundColor: 'var(--sk-surface-2)',
          borderColor: 'var(--sk-border)',
          color: 'var(--sk-muted)',
        }}
      >
        <span className="min-w-0 truncate">
          Hukuki danışmanlık değildir; avukatın yerini almaz. LexDetectors · SözlükKalkanı Kural
          Motoru ile imza öncesi ön kontrol aracıdır.
        </span>
        {!presentationMode && (
          <span
            className="hidden md:inline shrink-0 whitespace-nowrap"
            style={{ color: 'var(--sk-dim)' }}
          >
            Verileriniz cihazınızda kalır
          </span>
        )}
      </footer>

      <ThemeCustomizer
        isOpen={themeDrawerOpen}
        onClose={() => setThemeDrawerOpen(false)}
        theme={theme}
        onChangeTheme={setTheme}
      />

      <VaultDrawer
        isOpen={vaultDrawerOpen}
        onClose={() => setVaultDrawerOpen(false)}
        items={vaultItems}
        onDeleteItem={handleDeleteVaultItem}
        onUpdateItemStatus={handleUpdateVaultStatus}
        onLoadItem={handleLoadVaultItem}
        onRestoreBackup={handleRestoreEncryptedBackup}
        monthlyBudgetLimit={monthlyBudgetLimit}
        onChangeMonthlyBudgetLimit={handleChangeMonthlyBudget}
        rulePack={rulePack}
        onChangeRulePack={setRulePack}
        redLineRules={redLineRules}
        onChangeRedLineRules={setRedLineRules}
        theme={theme}
      />

      <CommandPalette
        isOpen={commandPaletteOpen}
        onClose={() => setCommandPaletteOpen(false)}
        themeMode={theme.mode}
        presentationMode={presentationMode}
        spotlightMode={spotlightMode}
        redactedSharing={redactedSharing}
        hasResult={Boolean(result && !result.isEmpty)}
        onSelectProfile={(id) => {
          setDomainProfileId(id);
          setCompareMode(false);
        }}
        onSelectScenario={handleSelectScenario}
        onToggleThemeMode={() =>
          setTheme((curr) => switchThemeMode(curr, curr.mode === 'dark' ? 'light' : 'dark'))
        }
        onTogglePresentationMode={() => {
          setCompareMode(false);
          setPresentationMode((p) => !p);
        }}
        onToggleSpotlightMode={() => setSpotlightMode((p) => !p)}
        onToggleRedactedSharing={() => setRedactedSharing((p) => !p)}
        onToggleCompareMode={() => {
          setPresentationMode(false);
          setCompareMode((p) => !p);
        }}
        onOpenThemeDrawer={() => setThemeDrawerOpen(true)}
        onOpenVaultDrawer={() => setVaultDrawerOpen(true)}
        onOpenSignShield={() => setSignShieldAction('png')}
        onDownloadPng={handleDownloadPng}
        onDownloadMarkdown={handleDownloadMarkdown}
      />

      <SignShieldModal
        isOpen={Boolean(signShieldAction)}
        onClose={() => setSignShieldAction(null)}
        onProceed={() => {
          if (signShieldAction === 'md') handleDownloadMarkdown();
          else handleDownloadPng();
        }}
        actionLabel={
          signShieldAction === 'md' ? 'Onayla ve Markdown İndir' : 'Onayla ve PNG Kartı İndir'
        }
        decisionSummary={decisionSummary}
        redLineHitCount={redLineHitCount}
      />
    </div>
  );
}
