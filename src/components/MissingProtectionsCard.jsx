import { AlertCircle } from 'lucide-react';

export default function MissingProtectionsCard({ items }) {
  if (!items || items.length === 0) return null;

  return (
    <section className="sk-surface p-4 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <AlertCircle className="w-4 h-4 shrink-0" style={{ color: 'var(--sk-amber)' }} />
          <h3
            className="text-[11px] font-semibold uppercase tracking-wider truncate"
            style={{ color: 'var(--sk-amber)' }}
          >
            Metinde Ne Eksik? (Muallak Noktalar)
          </h3>
        </div>
        <span className="text-[11px] font-mono-tabular shrink-0" style={{ color: 'var(--sk-muted)' }}>
          {items.length} eksik
        </span>
      </div>

      <ul className="space-y-1.5">
        {items.map((item, idx) => (
          <li
            key={idx}
            className="text-xs flex items-start gap-2.5 leading-relaxed"
            style={{ color: 'var(--sk-text)' }}
          >
            <span
              className="w-1.5 h-1.5 rounded-full shrink-0 mt-1.5"
              style={{ backgroundColor: 'var(--sk-amber)' }}
            />
            <span>{item}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
