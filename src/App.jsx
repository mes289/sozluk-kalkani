import { useRef, useState } from 'react';
import Header from './components/Header';
import LeftPanel from './components/LeftPanel';
import RightPanel from './components/RightPanel';
import {
  analyzeContract,
  formatReportText,
  formatMarkdownReport,
} from './engine/analyzer';

/**
 * SözlükKalkanı — Sakin Karanlık Mod Split-View Masaüstü Uygulaması
 */
export default function App() {
  const [text, setText] = useState('');
  const [activeScenarioId, setActiveScenarioId] = useState(null);
  const [result, setResult] = useState(null);
  const [viewMode, setViewMode] = useState('edit'); // 'edit' | 'preview' | 'diff'
  const [reportCopied, setReportCopied] = useState(false);
  const [focusedFindingId, setFocusedFindingId] = useState(null);
  const focusTimerRef = useRef(null);

  const handleFocusFinding = (findingId) => {
    if (!findingId) return;
    setFocusedFindingId(findingId);

    // İlgili kartı sağ panelde yumuşakça ortala
    requestAnimationFrame(() => {
      const el = document.querySelector(`[data-finding-id="${findingId}"]`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    });

    if (focusTimerRef.current) clearTimeout(focusTimerRef.current);
    focusTimerRef.current = setTimeout(() => {
      setFocusedFindingId((curr) => (curr === findingId ? null : curr));
    }, 1500);
  };

  const runAnalysis = (inputText, switchToPreview = false) => {
    const trimmed = (inputText || '').trim();
    if (trimmed.length < 15) {
      setResult(null);
      if (viewMode === 'preview') setViewMode('edit');
      return;
    }
    const analysis = analyzeContract(inputText);
    setResult(analysis);
    if (switchToPreview && !analysis.isEmpty) {
      setViewMode('preview');
    }
  };

  const handleSelectScenario = (scenario) => {
    setText(scenario.text);
    setActiveScenarioId(scenario.id);
    runAnalysis(scenario.text, true);
  };

  const handleTextChange = (newText, autoScan = false) => {
    setText(newText);
    setActiveScenarioId(null);

    // Metin temizlenir veya çok kısalırsa sağdaki eski analiz kartlarını da temizle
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

  const handleClear = () => {
    setText('');
    setActiveScenarioId(null);
    setResult(null);
    setViewMode('edit');
    setReportCopied(false);
  };

  const handleCopyReport = async () => {
    if (!result || result.isEmpty) return;
    const reportText = formatReportText(result);
    try {
      await navigator.clipboard.writeText(reportText);
      setReportCopied(true);
      setTimeout(() => setReportCopied(false), 2200);
    } catch {
      // Clipboard API engellenirse sessiz geç
    }
  };

  const handleDownloadMarkdown = () => {
    if (!result || result.isEmpty) return;
    const markdown = formatMarkdownReport(result);
    const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'sozluk-kalkani-rapor.md';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col bg-[#0E1117] text-[#D6DCE5]">
      <Header
        hasResult={Boolean(result && !result.isEmpty)}
        onClear={handleClear}
        onCopyReport={handleCopyReport}
        onDownloadMarkdown={handleDownloadMarkdown}
        reportCopied={reportCopied}
      />

      <main className="flex-1 min-h-0 flex overflow-hidden">
        <LeftPanel
          text={text}
          onTextChange={handleTextChange}
          activeScenarioId={activeScenarioId}
          onSelectScenario={handleSelectScenario}
          onScan={handleScan}
          result={result}
          viewMode={viewMode}
          onViewModeChange={setViewMode}
          onHighlightClick={handleFocusFinding}
        />

        <RightPanel
          result={result}
          onSelectScenario={handleSelectScenario}
          focusedFindingId={focusedFindingId}
          onFocusFinding={handleFocusFinding}
        />
      </main>

      <footer className="shrink-0 h-9 px-5 bg-[#11161F] border-t border-[#232C3B] flex items-center justify-between gap-4 text-[11px] text-[#7E8A9B] overflow-hidden">
        <span className="min-w-0 truncate">
          Hukuki danışmanlık değildir; avukatın yerini almaz. İmza öncesi gözden kaçabilecek
          riskleri fark ettiren bir ön kontrol aracıdır.
        </span>
        <span className="hidden md:inline shrink-0 text-[#667285] font-mono-tabular whitespace-nowrap">
          %100 İstemci Taraflı • Çevrimdışı Hazır
        </span>
      </footer>
    </div>
  );
}
