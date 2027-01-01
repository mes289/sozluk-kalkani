import { useMemo, useState } from 'react';
import {
  Calendar,
  CheckSquare,
  Square,
  AlertTriangle,
  ShieldCheck,
  ChevronDown,
} from 'lucide-react';
import { simulateAcceptance } from '../engine/analyzer';

/**
 * Kabul Simülatörü ("Ya Evet Dersem?") — Sadeleştirilmiş Sürüm
 * 1. Ay / 6. Ay / Çıkış-İptal kartları varsayılan KAPALI (tıklayınca açılan ferah satırlar)
 */
export default function AcceptanceSimulator({ result }) {
  const findings = result?.findings || [];
  const [deselected, setDeselected] = useState({});
  const [openStages, setOpenStages] = useState({}); // varsayılan hepsi kapalı

  const selectedIds = useMemo(
    () => findings.filter((f) => !deselected[f.id]).map((f) => f.id),
    [findings, deselected]
  );

  const stages = useMemo(
    () => simulateAcceptance(result, selectedIds),
    [result, selectedIds]
  );

  const toggleClause = (id) => {
    setDeselected((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const toggleStage = (stageKey) => {
    setOpenStages((prev) => ({ ...prev, [stageKey]: !prev[stageKey] }));
  };

  if (findings.length === 0) {
    return (
      <div
        className="rounded-xl p-5 flex items-start gap-3"
        style={{ backgroundColor: 'var(--sk-surface)' }}
      >
        <ShieldCheck className="w-5 h-5 shrink-0 mt-0.5" style={{ color: 'var(--sk-green)' }} />
        <div className="space-y-1">
          <h3 className="text-sm font-medium" style={{ color: 'var(--sk-green)' }}>
            Simüle edilecek riskli madde bulunmuyor
          </h3>
          <p className="text-xs leading-relaxed" style={{ color: 'var(--sk-muted)' }}>
            Bu metinde 1. ay, 6. ay veya çıkış anında sürpriz mali/hukuki yaptırım doğuracak riskli
            hüküm tespit edilmedi.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Madde Seçimi */}
      <div
        className="rounded-xl p-4 space-y-3"
        style={{ backgroundColor: 'var(--sk-surface)' }}
      >
        <div className="flex items-center justify-between gap-2">
          <span
            className="text-[11px] font-medium uppercase tracking-wider"
            style={{ color: 'var(--sk-muted)' }}
          >
            Simülasyon Maddeleri ({selectedIds.length}/{findings.length})
          </span>
          <span className="text-[11px]" style={{ color: 'var(--sk-dim)' }}>
            Kaldırıp etkiyi görün
          </span>
        </div>

        <div className="flex flex-wrap gap-2">
          {findings.map((f) => {
            const checked = !deselected[f.id];
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => toggleClause(f.id)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs transition-colors cursor-pointer"
                style={{
                  backgroundColor: checked ? 'var(--sk-hover)' : 'var(--sk-bg)',
                  color: checked ? 'var(--sk-text-strong)' : 'var(--sk-dim)',
                }}
              >
                {checked ? (
                  <CheckSquare className="w-3.5 h-3.5" style={{ color: 'var(--sk-accent-soft)' }} />
                ) : (
                  <Square className="w-3.5 h-3.5" />
                )}
                <span>
                  {f.categoryLabel} (#{f.lineNumber})
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Varsayılan Kapalı 3 Kompakt Aşama Satırı */}
      <div className="space-y-2.5">
        {stages.map((st) => {
          const isOpen = Boolean(openStages[st.stage]);
          const isHigh = st.severity === 'high';
          const isMed = st.severity === 'medium';
          const accentColor = isHigh
            ? 'var(--sk-red)'
            : isMed
            ? 'var(--sk-amber)'
            : 'var(--sk-green)';

          return (
            <div
              key={st.stage}
              className="rounded-xl overflow-hidden transition-colors"
              style={{ backgroundColor: 'var(--sk-surface)' }}
            >
              <button
                type="button"
                onClick={() => toggleStage(st.stage)}
                aria-expanded={isOpen}
                className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left cursor-pointer transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className="px-2 py-0.5 rounded font-mono-tabular text-[11px] font-semibold shrink-0"
                    style={{
                      backgroundColor: isHigh
                        ? 'var(--sk-red-bg)'
                        : isMed
                        ? 'var(--sk-amber-bg)'
                        : 'var(--sk-green-bg)',
                      color: accentColor,
                    }}
                  >
                    {st.stage}
                  </span>
                  <span
                    className="text-sm font-medium truncate"
                    style={{ color: 'var(--sk-text-strong)' }}
                  >
                    {st.title}
                  </span>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {isHigh || isMed ? (
                    <AlertTriangle className="w-3.5 h-3.5" style={{ color: accentColor }} />
                  ) : (
                    <Calendar className="w-3.5 h-3.5" style={{ color: 'var(--sk-dim)' }} />
                  )}
                  <ChevronDown
                    className={`w-4 h-4 transition-transform duration-200 ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                    style={{ color: 'var(--sk-muted)' }}
                  />
                </div>
              </button>

              {isOpen && (
                <div
                  className="px-4 pb-4 pt-1 border-t animate-slide-down"
                  style={{ borderColor: 'var(--sk-border)' }}
                >
                  <ul className="space-y-2.5 pt-2">
                    {st.points.map((pt, idx) => (
                      <li
                        key={idx}
                        className="text-xs leading-6 flex items-start gap-2.5"
                        style={{ color: 'var(--sk-text)' }}
                      >
                        <span
                          className="w-1.5 h-1.5 rounded-full shrink-0 mt-2"
                          style={{ backgroundColor: accentColor }}
                        />
                        <span>{pt}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
