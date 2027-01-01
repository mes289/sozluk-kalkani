import { Wallet, Receipt, CalendarClock, Repeat } from 'lucide-react';

export default function MoneyDateGrid({ moneyAndDates }) {
  const items = [
    { label: 'Toplam Maliyet / Aylık Tutar', value: moneyAndDates.monthlyCost, icon: Wallet },
    { label: 'Ek Ücretler / Cezai Tutar', value: moneyAndDates.extraFees, icon: Receipt },
    { label: 'Son İptal Günü / İhbar Süresi', value: moneyAndDates.cancelDeadline, icon: CalendarClock },
    { label: 'Taahhüt Bitişi / Yenileme Kuralı', value: moneyAndDates.commitmentEnd, icon: Repeat },
  ];

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2
          className="text-[11px] font-semibold uppercase tracking-wider"
          style={{ color: 'var(--sk-muted)' }}
        >
          2. Para & Tarih Özeti
        </h2>
        <span className="text-[11px] truncate" style={{ color: 'var(--sk-dim)' }}>
          Metinden otomatik çıkarıldı
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {items.map((item) => {
          const Icon = item.icon;
          const hasValue = Boolean(item.value);
          return (
            <div
              key={item.label}
              className="sk-surface p-4 flex flex-col justify-between gap-2 min-w-0"
            >
              <div className="flex items-center gap-2 min-w-0" style={{ color: 'var(--sk-muted)' }}>
                <Icon className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--sk-accent-soft)' }} />
                <span className="text-[11px] font-medium truncate">{item.label}</span>
              </div>
              <div
                title={hasValue ? item.value : 'Metinde belirtilmemiş'}
                className={`font-mono-tabular truncate ${
                  hasValue ? 'text-[13px] font-medium' : 'text-xs italic'
                }`}
                style={{ color: hasValue ? 'var(--sk-text-strong)' : 'var(--sk-dim)' }}
              >
                {hasValue ? item.value : 'Metinde belirtilmemiş'}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
