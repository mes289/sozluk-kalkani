import { useEffect, useState } from 'react';
import { ClipboardCheck, CheckSquare, Square } from 'lucide-react';

export default function PreSignChecklist({ contractType }) {
  const [checkedMap, setCheckedMap] = useState({});

  useEffect(() => {
    setCheckedMap({});
  }, [contractType?.id]);

  if (!contractType || !contractType.checklist || contractType.checklist.length === 0) {
    return null;
  }

  const toggle = (idx) => {
    setCheckedMap((prev) => ({ ...prev, [idx]: !prev[idx] }));
  };

  const completedCount = Object.values(checkedMap).filter(Boolean).length;

  return (
    <section className="rounded-xl bg-[#151B24] border border-[#232C3B] p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <ClipboardCheck className="w-4 h-4 text-[#5FB38B] shrink-0" />
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#9AA4B2] truncate">
            İmza Öncesi Kontrol Listesi — {contractType.label}
          </h3>
        </div>
        <span className="text-[11px] font-mono-tabular text-[#5FB38B] shrink-0">
          {completedCount}/{contractType.checklist.length}
        </span>
      </div>

      <div className="space-y-2">
        {contractType.checklist.map((item, idx) => {
          const isChecked = Boolean(checkedMap[idx]);
          return (
            <button
              key={idx}
              type="button"
              onClick={() => toggle(idx)}
              className={`w-full text-left px-3 py-2 rounded-lg border flex items-start gap-2.5 transition-colors cursor-pointer ${
                isChecked
                  ? 'bg-[#5FB38B]/8 border-[#5FB38B]/25 text-[#7E8A9B] line-through'
                  : 'bg-[#0E1117]/60 hover:bg-[#1A2230] border-[#232C3B] text-[#C8D1DC]'
              }`}
            >
              {isChecked ? (
                <CheckSquare className="w-4 h-4 text-[#5FB38B] shrink-0 mt-0.5" />
              ) : (
                <Square className="w-4 h-4 text-[#5F6B7C] shrink-0 mt-0.5" />
              )}
              <span className="text-xs leading-relaxed">{item}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
