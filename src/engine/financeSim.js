/**
 * SözlükKalkanı — İnteraktif Enflasyon / Zam, Erken Çıkış & Taksit Simülatörü
 * %100 İstemci Taraflı Deterministik Finansal Stres Testi
 */

export function formatTRY(amount) {
  if (!Number.isFinite(amount)) return '0 TL';
  return `${Math.round(amount).toLocaleString('tr-TR')} TL`;
}

/**
 * 1) Aylık sabit bedel için +%20, +%40, +%60 artış stres testi
 */
export function simulateInflationStress(monthlyAmount, months = 12) {
  const baseMonthly = Math.max(0, Number(monthlyAmount) || 0);
  const periodMonths = Math.max(1, Math.min(60, Number(months) || 12));
  const baseTotal = baseMonthly * periodMonths;
  const rates = [20, 40, 60];

  return {
    baseMonthly,
    periodMonths,
    baseTotal,
    scenarios: rates.map((rate) => {
      const nextMonthly = Math.round(baseMonthly * (1 + rate / 100));
      const nextTotal = nextMonthly * periodMonths;
      const extraPerMonth = nextMonthly - baseMonthly;
      const extraTotal = nextTotal - baseTotal;
      return {
        rate,
        label: `%${rate} Artış`,
        nextMonthly,
        nextTotal,
        extraPerMonth,
        extraTotal,
      };
    }),
  };
}

/**
 * 2) Erken Çıkış & "İlk X Ay İndirimli, Erken Çıkarsan Farkı Ödersin" Hesaplayıcısı
 */
export function simulateEarlyExit({
  monthlyAmount = 1500,
  totalMonths = 12,
  exitMonth = 3,
  discountedMonths = 3,
  monthlyDiscount = 400,
  penaltyMonths = 0,
  penaltyMode = 'discount_clawback', // 'discount_clawback' | 'remaining_all' | 'remaining_half' | 'fixed_months'
}) {
  const monthly = Math.max(0, Number(monthlyAmount) || 0);
  const totalM = Math.max(2, Math.min(48, Math.round(Number(totalMonths) || 12)));
  const exitM = Math.max(1, Math.min(totalM - 1, Math.round(Number(exitMonth) || 3)));
  const discM = Math.max(0, Math.min(totalM, Math.round(Number(discountedMonths) || 0)));
  const discAmt = Math.max(0, Number(monthlyDiscount) || 0);
  const penM = Math.max(0, Math.min(12, Math.round(Number(penaltyMonths) || 0)));

  const remainingMonths = totalM - exitM;
  const usedDiscountMonths = Math.min(exitM, discM);
  const effectiveDiscountedPrice = Math.max(0, monthly - discAmt);

  // Çıkış anına kadar ödenmiş tutar
  const paidSoFar =
    usedDiscountMonths * effectiveDiscountedPrice +
    Math.max(0, exitM - usedDiscountMonths) * monthly;

  // Çıkış anında yansıyacak ceza / fark
  let exitPenalty = 0;
  let penaltyExplanation = '';

  if (penaltyMode === 'remaining_all') {
    exitPenalty = remainingMonths * monthly;
    penaltyExplanation = `Kullanılmayan kalan ${remainingMonths} ayın tamamı tahsil edilir.`;
  } else if (penaltyMode === 'remaining_half') {
    exitPenalty = Math.round((remainingMonths * monthly) / 2);
    penaltyExplanation = `Kullanılmayan kalan ${remainingMonths} ayın yarısı cayma bedeli olarak kesilir.`;
  } else if (penaltyMode === 'fixed_months') {
    exitPenalty = penM * monthly;
    penaltyExplanation = `${penM} aylık sabit cezai şart uygulanır.`;
  } else {
    // discount_clawback: ilk X ay indirim geri ödemesi
    exitPenalty = usedDiscountMonths * discAmt;
    penaltyExplanation =
      usedDiscountMonths > 0
        ? `İlk ${usedDiscountMonths} ayda aldığınız aylık ${formatTRY(discAmt)} indirim farkı topluca geri alınır.`
        : 'İndirimli ay kullanılmadığı için indirim geri ödemesi oluşmuyor.';
  }

  const grandTotalCost = paidSoFar + exitPenalty;
  const effectiveMonthlyAverage = Math.round(grandTotalCost / exitM);

  return {
    exitMonth: exitM,
    totalMonths: totalM,
    remainingMonths,
    usedDiscountMonths,
    paidSoFar,
    exitPenalty,
    grandTotalCost,
    effectiveMonthlyAverage,
    penaltyExplanation,
  };
}

/**
 * 3) Taksit vs. Peşin Reel Maliyet Karşılaştırıcı
 */
export function compareCashVsInstallment({
  cashPrice = 20000,
  installmentCount = 12,
  monthlyInstallment = 2250,
}) {
  const cash = Math.max(0, Number(cashPrice) || 0);
  const count = Math.max(1, Math.min(60, Math.round(Number(installmentCount) || 12)));
  const monthly = Math.max(0, Number(monthlyInstallment) || 0);

  const installmentTotal = monthly * count;
  const extraBurden = Math.max(0, installmentTotal - cash);
  const extraPercent = cash > 0 ? Math.round((extraBurden / cash) * 1000) / 10 : 0;

  let verdict = 'Vade farkı yok — taksit avantajlı görünüyor.';
  if (extraPercent >= 35) {
    verdict = `Çok yüksek vade farkı (%${extraPercent}) — peşin fiyata göre ciddi ek yük oluşuyor.`;
  } else if (extraPercent >= 15) {
    verdict = `Belirgin vade farkı (%${extraPercent}) — toplamda ${formatTRY(extraBurden)} fazladan ödersiniz.`;
  } else if (extraPercent > 0) {
    verdict = `Sınırlı vade farkı (%${extraPercent}) — bütçenize göre kabul edilebilir düzeyde.`;
  }

  return {
    cashPrice: cash,
    installmentCount: count,
    monthlyInstallment: monthly,
    installmentTotal,
    extraBurden,
    extraPercent,
    verdict,
  };
}
