import { useMemo, useState } from 'react';
import { CalendarClock, Download, Check } from 'lucide-react';
import { calculateCancellationWindow, generateIcsContent } from '../engine/icsGenerator';

/**
 * İptal & Cayma Penceresi Hesaplayıcı + Tek Tıkla .ics Takvim Hatırlatıcısı
 */
export default function CancellationCalculatorCard({ result }) {
  const ctx = result?.financialContext;
  const initialWindow = result?.cancellationWindow;

  const [customStartISO, setCustomStartISO] = useState('');
  const [downloaded, setDownloaded] = useState(false);

  const computed = useMemo(() => {
    if (!initialWindow && !customStartISO) return null;
    if (!customStartISO) return initialWindow;
    return calculateCancellationWindow({
      startDateStr: customStartISO,
      commitmentMonths: ctx?.commitmentMonths,
      noticeDays: ctx?.noticeDays,
      noticeHours: ctx?.noticeHours,
      contractTypeId: result?.contractType?.id,
    });
  }, [initialWindow, customStartISO, ctx, result?.contractType?.id]);

  if (!computed) return null;

  const handleDownloadIcs = () => {
    const ics = generateIcsContent({
      title: `LexDetectors — ${result.contractType?.label || 'Sözleşme'} Son İptal Günü`,
      deadlineDate: computed.lastCancelDate,
      description: `${computed.explanation} Bitiş tarihi: ${computed.endDateFormatted}.`,
    });
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lexdetectors-iptal-${computed.lastCancelDateFormatted.replace(/\./g, '-')}.ics`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setDownloaded(true);
    setTimeout(() => setDownloaded(false), 2000);
  };

  return (
    <section className="sk-surface p-4 space-y-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2 min-w-0">
          <CalendarClock className="w-4 h-4 shrink-0" style={{ color: 'var(--sk-accent-soft)' }} />
          <h3
            className="text-[11px] font-semibold uppercase tracking-wider truncate"
            style={{ color: 'var(--sk-text-strong)' }}
          >
            İptal & Cayma Penceresi Hesaplayıcı
          </h3>
        </div>

        <button
          type="button"
          onClick={handleDownloadIcs}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium border transition-colors cursor-pointer"
          style={{
            backgroundColor: downloaded ? 'var(--sk-green-bg)' : 'var(--sk-bg)',
            borderColor: downloaded ? 'var(--sk-green-border)' : 'var(--sk-border-strong)',
            color: downloaded ? 'var(--sk-green)' : 'var(--sk-accent-soft)',
          }}
        >
          {downloaded ? (
            <>
              <Check className="w-3.5 h-3.5" />
              .ics İndirildi
            </>
          ) : (
            <>
              <Download className="w-3.5 h-3.5" />
              .ics Hatırlatıcı İndir
            </>
          )}
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <div
          className="p-2.5 rounded-lg border space-y-1"
          style={{ backgroundColor: 'var(--sk-bg)', borderColor: 'var(--sk-border)' }}
        >
          <span className="text-[10px] uppercase tracking-wider block" style={{ color: 'var(--sk-muted)' }}>
            Başlangıç Tarihi
          </span>
          <input
            type="date"
            value={customStartISO || computed.startDateISO}
            onChange={(e) => setCustomStartISO(e.target.value)}
            className="w-full bg-transparent text-xs font-mono-tabular font-semibold focus:outline-none"
            style={{ color: 'var(--sk-text-strong)' }}
          />
        </div>

        <div
          className="p-2.5 rounded-lg border space-y-1"
          style={{ backgroundColor: 'var(--sk-bg)', borderColor: 'var(--sk-border)' }}
        >
          <span className="text-[10px] uppercase tracking-wider block" style={{ color: 'var(--sk-muted)' }}>
            Tahmini Dönem Bitişi
          </span>
          <div className="text-xs font-mono-tabular font-semibold" style={{ color: 'var(--sk-text-strong)' }}>
            {computed.endDateFormatted}
          </div>
        </div>

        <div
          className="p-2.5 rounded-lg border space-y-1"
          style={{ backgroundColor: 'var(--sk-amber-bg)', borderColor: 'var(--sk-amber-border)' }}
        >
          <span className="text-[10px] uppercase tracking-wider block" style={{ color: 'var(--sk-amber)' }}>
            Son İptal Bildirimi
          </span>
          <div className="text-xs font-mono-tabular font-bold" style={{ color: 'var(--sk-amber)' }}>
            {computed.lastCancelDateFormatted}
          </div>
        </div>
      </div>

      <p className="text-[11px]" style={{ color: 'var(--sk-muted)' }}>
        {computed.explanation} (.ics dosyası 3 gün öncesi için otomatik alarm içerir.)
      </p>
    </section>
  );
}
