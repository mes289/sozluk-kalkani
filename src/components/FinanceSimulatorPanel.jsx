import { useEffect, useMemo, useState } from 'react';
import { TrendingUp, SlidersHorizontal, Calculator, ChevronDown } from 'lucide-react';
import {
  compareCashVsInstallment,
  formatTRY,
  simulateEarlyExit,
  simulateInflationStress,
} from '../engine/financeSim';

/**
 * İnteraktif Enflasyon / Zam, Erken Çıkış & Taksit Simülatörü
 * - Sıfır jargon, sade günlük Türkçe kontroller
 * - Metinden okunan aylık tutar ve taahhüt süresini otomatik ön doldurur
 */
export default function FinanceSimulatorPanel({ result }) {
  const detectedMonthly = result?.financialContext?.monthlyAmount || 0;
  const detectedMonths = result?.financialContext?.commitmentMonths || 12;

  const [monthlyInput, setMonthlyInput] = useState(detectedMonthly || 1500);
  const [totalMonths, setTotalMonths] = useState(Math.max(2, Math.min(36, detectedMonths || 12)));
  const [exitMonth, setExitMonth] = useState(3);
  const [penaltyMode, setPenaltyMode] = useState('discount_clawback');
  const [discountedMonths, setDiscountedMonths] = useState(3);
  const [monthlyDiscount, setMonthlyDiscount] = useState(350);
  const [penaltyMonths, setPenaltyMonths] = useState(3);

  const [showInstallment, setShowInstallment] = useState(false);
  const [cashPrice, setCashPrice] = useState(24000);
  const [installmentCount, setInstallmentCount] = useState(12);
  const [monthlyInstallment, setMonthlyInstallment] = useState(2650);

  // Yeni sözleşme tarandığında alanları otomatik eşitle
  useEffect(() => {
    const nextMonthly = result?.financialContext?.monthlyAmount || 1500;
    const nextTotal = Math.max(2, Math.min(36, result?.financialContext?.commitmentMonths || 12));
    setMonthlyInput(nextMonthly);
    setTotalMonths(nextTotal);
    setExitMonth(Math.min(3, Math.max(1, nextTotal - 1)));
  }, [result?.financialContext?.monthlyAmount, result?.financialContext?.commitmentMonths]);

  const inflationSim = useMemo(
    () => simulateInflationStress(monthlyInput, 12),
    [monthlyInput]
  );

  const earlyExitSim = useMemo(
    () =>
      simulateEarlyExit({
        monthlyAmount: monthlyInput,
        totalMonths,
        exitMonth,
        discountedMonths,
        monthlyDiscount,
        penaltyMonths,
        penaltyMode,
      }),
    [monthlyInput, totalMonths, exitMonth, discountedMonths, monthlyDiscount, penaltyMonths, penaltyMode]
  );

  const installmentSim = useMemo(
    () =>
      compareCashVsInstallment({
        cashPrice,
        installmentCount,
        monthlyInstallment,
      }),
    [cashPrice, installmentCount, monthlyInstallment]
  );

  return (
    <div className="space-y-4">
      {/* 1. Enflasyon / Zam Stres Testi */}
      <div
        className="rounded-xl p-4 space-y-3.5"
        style={{ backgroundColor: 'var(--sk-surface)', border: 'var(--sk-border-w) solid var(--sk-border)' }}
      >
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4" style={{ color: 'var(--sk-amber)' }} />
            <div>
              <h3 className="text-sm font-semibold" style={{ color: 'var(--sk-text-strong)' }}>
                Zam / Artış Stres Testi
              </h3>
              <p className="text-xs" style={{ color: 'var(--sk-muted)' }}>
                Aylık ödeme %20, %40 veya %60 artarsa bütçeniz ne kadar etkilenir?
              </p>
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs">
            <span style={{ color: 'var(--sk-muted)' }}>Aylık Tutar:</span>
            <input
              type="number"
              min="0"
              step="100"
              value={monthlyInput}
              onChange={(e) => setMonthlyInput(Math.max(0, Number(e.target.value) || 0))}
              className="w-28 px-2.5 py-1.5 rounded-lg border text-xs font-mono-tabular text-right focus:outline-none"
              style={{
                backgroundColor: 'var(--sk-bg)',
                borderColor: 'var(--sk-border)',
                color: 'var(--sk-text-strong)',
              }}
            />
            <span className="font-mono-tabular text-[11px]" style={{ color: 'var(--sk-dim)' }}>
              TL
            </span>
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {inflationSim.scenarios.map((sc) => (
            <div
              key={sc.rate}
              className="p-3 rounded-lg space-y-1"
              style={{ backgroundColor: 'var(--sk-surface-2)' }}
            >
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold" style={{ color: 'var(--sk-amber)' }}>
                  +{sc.label}
                </span>
                <span className="text-[11px] font-mono-tabular" style={{ color: 'var(--sk-dim)' }}>
                  +{formatTRY(sc.extraPerMonth)}/ay
                </span>
              </div>
              <div
                className="text-base font-mono-tabular font-bold"
                style={{ color: 'var(--sk-text-strong)' }}
              >
                {formatTRY(sc.nextMonthly)} <span className="text-[11px] font-normal">/ ay</span>
              </div>
              <div className="text-[11px] font-mono-tabular" style={{ color: 'var(--sk-muted)' }}>
                Yıllık toplam: {formatTRY(sc.nextTotal)}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 2. İnteraktif Erken Çıkış & İndirim Geri Ödeme Hesaplayıcısı */}
      <div
        className="rounded-xl p-4 space-y-3.5"
        style={{ backgroundColor: 'var(--sk-surface)', border: 'var(--sk-border-w) solid var(--sk-border)' }}
      >
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="w-4 h-4" style={{ color: 'var(--sk-accent-soft)' }} />
          <div>
            <h3 className="text-sm font-semibold" style={{ color: 'var(--sk-text-strong)' }}>
              &ldquo;{earlyExitSim.exitMonth}. Ayda Çıkarsam Ne Öderim?&rdquo;
            </h3>
            <p className="text-xs" style={{ color: 'var(--sk-muted)' }}>
              Kaydırıcıyı oynatarak erken ayrılma ve indirim geri ödeme yükünü anında hesaplayın.
            </p>
          </div>
        </div>

        {/* Ceza Tipi Seçici */}
        <div className="flex items-center gap-1.5 flex-wrap">
          {[
            { id: 'discount_clawback', label: 'İndirim Geri Ödemesi' },
            { id: 'remaining_half', label: 'Kalan Ayların Yarısı' },
            { id: 'remaining_all', label: 'Kalan Ayların Tamamı' },
            { id: 'fixed_months', label: 'Sabit Ceza (N Ay)' },
          ].map((mode) => (
            <button
              key={mode.id}
              type="button"
              onClick={() => setPenaltyMode(mode.id)}
              className="px-2.5 py-1.5 rounded-lg text-xs font-medium border cursor-pointer transition-colors"
              style={{
                backgroundColor: penaltyMode === mode.id ? 'var(--sk-hover)' : 'var(--sk-surface-2)',
                borderColor: penaltyMode === mode.id ? 'var(--sk-accent-soft)' : 'var(--sk-border)',
                color: penaltyMode === mode.id ? 'var(--sk-text-strong)' : 'var(--sk-muted)',
              }}
            >
              {mode.label}
            </button>
          ))}
        </div>

        {/* Kaydırıcılar */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="space-y-1.5 block">
            <div className="flex justify-between text-xs">
              <span style={{ color: 'var(--sk-muted)' }}>Çıkış Ayı</span>
              <span className="font-mono-tabular font-semibold" style={{ color: 'var(--sk-text-strong)' }}>
                {earlyExitSim.exitMonth}. Ay / {totalMonths} Ay
              </span>
            </div>
            <input
              type="range"
              min="1"
              max={Math.max(1, totalMonths - 1)}
              value={earlyExitSim.exitMonth}
              onChange={(e) => setExitMonth(Number(e.target.value))}
              className="w-full cursor-pointer accent-[var(--sk-accent)]"
            />
          </label>

          <label className="space-y-1.5 block">
            <div className="flex justify-between text-xs">
              <span style={{ color: 'var(--sk-muted)' }}>Toplam Taahhüt Süresi</span>
              <span className="font-mono-tabular font-semibold" style={{ color: 'var(--sk-text-strong)' }}>
                {totalMonths} Ay
              </span>
            </div>
            <input
              type="range"
              min="3"
              max="36"
              value={totalMonths}
              onChange={(e) => {
                const next = Number(e.target.value);
                setTotalMonths(next);
                if (exitMonth >= next) setExitMonth(next - 1);
              }}
              className="w-full cursor-pointer accent-[var(--sk-accent)]"
            />
          </label>
        </div>

        {penaltyMode === 'discount_clawback' && (
          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1 block text-xs">
              <span style={{ color: 'var(--sk-muted)' }}>İndirimli İlk Ay Sayısı</span>
              <input
                type="number"
                min="0"
                max={totalMonths}
                value={discountedMonths}
                onChange={(e) => setDiscountedMonths(Math.max(0, Number(e.target.value) || 0))}
                className="w-full px-2.5 py-1.5 rounded-lg border text-xs font-mono-tabular focus:outline-none"
                style={{
                  backgroundColor: 'var(--sk-bg)',
                  borderColor: 'var(--sk-border)',
                  color: 'var(--sk-text-strong)',
                }}
              />
            </label>
            <label className="space-y-1 block text-xs">
              <span style={{ color: 'var(--sk-muted)' }}>Aylık İndirim Farkı (TL)</span>
              <input
                type="number"
                min="0"
                step="50"
                value={monthlyDiscount}
                onChange={(e) => setMonthlyDiscount(Math.max(0, Number(e.target.value) || 0))}
                className="w-full px-2.5 py-1.5 rounded-lg border text-xs font-mono-tabular focus:outline-none"
                style={{
                  backgroundColor: 'var(--sk-bg)',
                  borderColor: 'var(--sk-border)',
                  color: 'var(--sk-text-strong)',
                }}
              />
            </label>
          </div>
        )}

        {penaltyMode === 'fixed_months' && (
          <label className="space-y-1 block text-xs max-w-xs">
            <span style={{ color: 'var(--sk-muted)' }}>Sabit Ceza Katı (Kaç Aylık?)</span>
            <input
              type="number"
              min="1"
              max="12"
              value={penaltyMonths}
              onChange={(e) => setPenaltyMonths(Math.max(1, Number(e.target.value) || 1))}
              className="w-full px-2.5 py-1.5 rounded-lg border text-xs font-mono-tabular focus:outline-none"
              style={{
                backgroundColor: 'var(--sk-bg)',
                borderColor: 'var(--sk-border)',
                color: 'var(--sk-text-strong)',
              }}
            />
          </label>
        )}

        {/* Sonuç Özeti */}
        <div className="grid grid-cols-3 gap-2.5 pt-1">
          <div className="p-2.5 rounded-lg" style={{ backgroundColor: 'var(--sk-surface-2)' }}>
            <div className="text-[10px] uppercase tracking-wider" style={{ color: 'var(--sk-dim)' }}>
              Çıkışa Kadar Ödenen
            </div>
            <div className="text-sm font-mono-tabular font-semibold mt-0.5" style={{ color: 'var(--sk-text-strong)' }}>
              {formatTRY(earlyExitSim.paidSoFar)}
            </div>
          </div>
          <div className="p-2.5 rounded-lg" style={{ backgroundColor: 'var(--sk-red-bg)' }}>
            <div className="text-[10px] uppercase tracking-wider" style={{ color: 'var(--sk-red)' }}>
              Çıkış Cezası / Fark
            </div>
            <div className="text-sm font-mono-tabular font-bold mt-0.5" style={{ color: 'var(--sk-red)' }}>
              {formatTRY(earlyExitSim.exitPenalty)}
            </div>
          </div>
          <div className="p-2.5 rounded-lg" style={{ backgroundColor: 'var(--sk-surface-2)' }}>
            <div className="text-[10px] uppercase tracking-wider" style={{ color: 'var(--sk-dim)' }}>
              Gerçek Aylık Maliyet
            </div>
            <div className="text-sm font-mono-tabular font-semibold mt-0.5" style={{ color: 'var(--sk-amber)' }}>
              {formatTRY(earlyExitSim.effectiveMonthlyAverage)}/ay
            </div>
          </div>
        </div>
        <p className="text-xs leading-relaxed" style={{ color: 'var(--sk-muted)' }}>
          {earlyExitSim.penaltyExplanation}
        </p>
      </div>

      {/* 3. Taksit vs. Peşin Reel Maliyet Karşılaştırıcı (Açılır) */}
      <div
        className="rounded-xl overflow-hidden"
        style={{ backgroundColor: 'var(--sk-surface)', border: 'var(--sk-border-w) solid var(--sk-border)' }}
      >
        <button
          type="button"
          onClick={() => setShowInstallment((p) => !p)}
          aria-expanded={showInstallment}
          className="w-full px-4 py-3 flex items-center justify-between gap-2 text-left cursor-pointer"
        >
          <div className="flex items-center gap-2">
            <Calculator className="w-4 h-4" style={{ color: 'var(--sk-green)' }} />
            <span className="text-xs font-semibold" style={{ color: 'var(--sk-text-strong)' }}>
              Taksit vs. Peşin Gerçek Maliyet Hesaplayıcı
            </span>
          </div>
          <ChevronDown
            className={`w-4 h-4 transition-transform ${showInstallment ? 'rotate-180' : ''}`}
            style={{ color: 'var(--sk-muted)' }}
          />
        </button>

        {showInstallment && (
          <div className="px-4 pb-4 pt-1 space-y-3 border-t animate-slide-down" style={{ borderColor: 'var(--sk-border)' }}>
            <div className="grid grid-cols-3 gap-2.5">
              <label className="space-y-1 text-xs block">
                <span style={{ color: 'var(--sk-muted)' }}>Peşin Fiyat (TL)</span>
                <input
                  type="number"
                  min="0"
                  step="500"
                  value={cashPrice}
                  onChange={(e) => setCashPrice(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full px-2.5 py-1.5 rounded-lg border text-xs font-mono-tabular focus:outline-none"
                  style={{
                    backgroundColor: 'var(--sk-bg)',
                    borderColor: 'var(--sk-border)',
                    color: 'var(--sk-text-strong)',
                  }}
                />
              </label>
              <label className="space-y-1 text-xs block">
                <span style={{ color: 'var(--sk-muted)' }}>Taksit Sayısı</span>
                <input
                  type="number"
                  min="1"
                  max="60"
                  value={installmentCount}
                  onChange={(e) => setInstallmentCount(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full px-2.5 py-1.5 rounded-lg border text-xs font-mono-tabular focus:outline-none"
                  style={{
                    backgroundColor: 'var(--sk-bg)',
                    borderColor: 'var(--sk-border)',
                    color: 'var(--sk-text-strong)',
                  }}
                />
              </label>
              <label className="space-y-1 text-xs block">
                <span style={{ color: 'var(--sk-muted)' }}>Aylık Taksit (TL)</span>
                <input
                  type="number"
                  min="0"
                  step="50"
                  value={monthlyInstallment}
                  onChange={(e) => setMonthlyInstallment(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full px-2.5 py-1.5 rounded-lg border text-xs font-mono-tabular focus:outline-none"
                  style={{
                    backgroundColor: 'var(--sk-bg)',
                    borderColor: 'var(--sk-border)',
                    color: 'var(--sk-text-strong)',
                  }}
                />
              </label>
            </div>

            <div className="p-3 rounded-lg space-y-1" style={{ backgroundColor: 'var(--sk-surface-2)' }}>
              <div className="flex items-center justify-between text-xs font-mono-tabular">
                <span style={{ color: 'var(--sk-muted)' }}>Taksitli Toplam:</span>
                <span className="font-semibold" style={{ color: 'var(--sk-text-strong)' }}>
                  {formatTRY(installmentSim.installmentTotal)} (+{formatTRY(installmentSim.extraBurden)} / %{installmentSim.extraPercent})
                </span>
              </div>
              <p className="text-xs" style={{ color: installmentSim.extraPercent >= 15 ? 'var(--sk-amber)' : 'var(--sk-green)' }}>
                {installmentSim.verdict}
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
