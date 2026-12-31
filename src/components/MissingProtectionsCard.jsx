import { AlertCircle } from 'lucide-react';

export default function MissingProtectionsCard({ items }) {
  if (!items || items.length === 0) return null;

  return (
    <section className="rounded-xl bg-[#151B24] border border-[#232C3B] p-4 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <AlertCircle className="w-4 h-4 text-[#D6A84F] shrink-0" />
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#D6A84F] truncate">
            Metinde Ne Eksik? (Muallak Noktalar)
          </h3>
        </div>
        <span className="text-[11px] font-mono-tabular text-[#8B95A5] shrink-0">
          {items.length} eksik
        </span>
      </div>

      <ul className="space-y-1.5">
        {items.map((item, idx) => (
          <li key={idx} className="text-xs text-[#B8C2D0] flex items-start gap-2.5 leading-relaxed">
            <span className="w-1.5 h-1.5 rounded-full bg-[#D6A84F]/80 shrink-0 mt-1.5" />
            <span>{item}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
