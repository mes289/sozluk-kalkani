import { Wallet, Receipt, CalendarClock, Repeat } from 'lucide-react';

export default function MoneyDateGrid({ moneyAndDates }) {
  const items = [
    {
      label: 'Toplam Maliyet / Aylık Tutar',
      value: moneyAndDates.monthlyCost,
      icon: Wallet,
    },
    {
      label: 'Ek Ücretler / Cezai Tutar',
      value: moneyAndDates.extraFees,
      icon: Receipt,
    },
    {
      label: 'Son İptal Günü / İhbar Süresi',
      value: moneyAndDates.cancelDeadline,
      icon: CalendarClock,
    },
    {
      label: 'Taahhüt Bitişi / Yenileme Kuralı',
      value: moneyAndDates.commitmentEnd,
      icon: Repeat,
    },
  ];

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[#7E8A9B]">
          2. Para & Tarih Özeti
        </h2>
        <span className="text-[11px] text-[#667285] truncate">Metinden otomatik çıkarıldı</span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {items.map((item) => {
          const Icon = item.icon;
          const hasValue = Boolean(item.value);
          return (
            <div
              key={item.label}
              className="p-4 rounded-xl bg-[#151B24] border border-[#232C3B] flex flex-col justify-between gap-2 min-w-0"
            >
              <div className="flex items-center gap-2 text-[#8B95A5] min-w-0">
                <Icon className="w-3.5 h-3.5 text-[#7AA2C9] shrink-0" />
                <span className="text-[11px] font-medium truncate">{item.label}</span>
              </div>
              <div
                title={hasValue ? item.value : 'Metinde belirtilmemiş'}
                className={`font-mono-tabular truncate ${
                  hasValue
                    ? 'text-[13px] text-[#D6DCE5] font-medium'
                    : 'text-xs text-[#667285] italic'
                }`}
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
