import { useMemo, useState } from 'react';
import { GitCompare, TrendingUp, TrendingDown, Minus, AlertOctagon } from 'lucide-react';
import { compareContractVersions } from '../engine/analyzer';

export default function DiffComparePanel({ currentText }) {
  const [oldText, setOldText] = useState('');
  const [newText, setNewText] = useState(currentText || '');

  const diff = useMemo(() => {
    if (!oldText.trim() && !newText.trim()) return null;
    return compareContractVersions(oldText, newText);
  }, [oldText, newText]);

  const formatDelta = (delta) => (delta > 0 ? `+${delta}` : `${delta}`);

  return (
    <div className="h-full overflow-y-auto p-4 space-y-3.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-medium text-[#A8B3C2]">
          <GitCompare className="w-3.5 h-3.5 text-[#7AA2C9]" />
          Eski / Yeni Sürüm Risk Karşılaştırması
        </div>
        {currentText && !newText && (
          <button
            type="button"
            onClick={() => setNewText(currentText)}
            className="text-[11px] text-[#7AA2C9] hover:underline cursor-pointer"
          >
            Mevcut metni Yeni Sürüm&apos;e aktar
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <label className="text-[11px] font-medium text-[#7E8A9B]">Eski Sürüm</label>
          <textarea
            value={oldText}
            onChange={(e) => setOldText(e.target.value)}
            placeholder="Önceki sözleşme metnini yapıştırın..."
            rows={5}
            spellCheck={false}
            className="w-full rounded-lg bg-[#0E1117] border border-[#232C3B] p-2.5 text-xs text-[#D6DCE5] placeholder:text-[#5F6B7C] focus:outline-none focus:border-[#3B5170] resize-none"
          />
        </div>
        <div className="space-y-1.5">
          <label className="text-[11px] font-medium text-[#7E8A9B]">Yeni Sürüm</label>
          <textarea
            value={newText}
            onChange={(e) => setNewText(e.target.value)}
            placeholder="Güncellenen yeni sözleşme metnini yapıştırın..."
            rows={5}
            spellCheck={false}
            className="w-full rounded-lg bg-[#0E1117] border border-[#232C3B] p-2.5 text-xs text-[#D6DCE5] placeholder:text-[#5F6B7C] focus:outline-none focus:border-[#3B5170] resize-none"
          />
        </div>
      </div>

      {diff ? (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2.5">
            <div className="px-3 py-2 rounded-lg bg-[#0E1117] border border-[#232C3B] flex items-center justify-between">
              <span className="text-[11px] text-[#7E8A9B]">Kırmızı Değişim</span>
              <span
                className={`inline-flex items-center gap-1 text-xs font-mono-tabular font-medium ${
                  diff.redDelta > 0
                    ? 'text-[#E06C75]'
                    : diff.redDelta < 0
                    ? 'text-[#5FB38B]'
                    : 'text-[#7E8A9B]'
                }`}
              >
                {diff.redDelta > 0 ? (
                  <TrendingUp className="w-3.5 h-3.5" />
                ) : diff.redDelta < 0 ? (
                  <TrendingDown className="w-3.5 h-3.5" />
                ) : (
                  <Minus className="w-3.5 h-3.5" />
                )}
                {diff.oldRed} → {diff.newRed} ({formatDelta(diff.redDelta)})
              </span>
            </div>

            <div className="px-3 py-2 rounded-lg bg-[#0E1117] border border-[#232C3B] flex items-center justify-between">
              <span className="text-[11px] text-[#7E8A9B]">Sarı Değişim</span>
              <span
                className={`inline-flex items-center gap-1 text-xs font-mono-tabular font-medium ${
                  diff.yellowDelta > 0
                    ? 'text-[#D6A84F]'
                    : diff.yellowDelta < 0
                    ? 'text-[#5FB38B]'
                    : 'text-[#7E8A9B]'
                }`}
              >
                {diff.yellowDelta > 0 ? (
                  <TrendingUp className="w-3.5 h-3.5" />
                ) : diff.yellowDelta < 0 ? (
                  <TrendingDown className="w-3.5 h-3.5" />
                ) : (
                  <Minus className="w-3.5 h-3.5" />
                )}
                {diff.oldYellow} → {diff.newYellow} ({formatDelta(diff.yellowDelta)})
              </span>
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-[11px] font-medium uppercase tracking-wider text-[#7E8A9B]">
              Yeni Eklenen Riskli Maddeler ({diff.newlyAddedRisks.length})
            </div>

            {diff.newlyAddedRisks.length === 0 ? (
              <div className="p-3 rounded-lg bg-[#0E1117] border border-[#5FB38B]/25 text-xs text-[#A8D5BE]">
                Yeni sürümde eklenen yeni bir riskli madde tespit edilmedi.
              </div>
            ) : (
              diff.newlyAddedRisks.map((risk) => (
                <div
                  key={risk.id}
                  className="p-3 rounded-lg bg-[#E06C75]/8 border border-[#E06C75]/20 space-y-1.5"
                >
                  <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#E06C75]">
                    <AlertOctagon className="w-3.5 h-3.5 shrink-0" />
                    <span>+ {risk.categoryLabel}</span>
                  </div>
                  <p className="text-xs text-[#A8B3C2] pl-2.5 border-l-2 border-[#E06C75]/50">
                    “{risk.originalSentence}”
                  </p>
                  <p className="text-xs text-[#D6DCE5]">{risk.plainTurkish}</p>
                </div>
              ))
            )}
          </div>
        </div>
      ) : (
        <div className="p-3 rounded-lg bg-[#0E1117]/70 border border-[#232C3B] text-xs text-[#7E8A9B]">
          Eski ve yeni sözleşme sürümlerini yapıştırarak yalnızca yeni eklenen riskli cümleleri
          anında görün.
        </div>
      )}
    </div>
  );
}
