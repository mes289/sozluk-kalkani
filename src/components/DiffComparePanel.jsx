import { useMemo, useState } from 'react';
import {
  GitCompare,
  TrendingUp,
  TrendingDown,
  Minus,
  AlertOctagon,
  Scale,
  Award,
} from 'lucide-react';
import { compareContractVersions, compareTwoOffers } from '../engine/analyzer';

/**
 * İki Metin Arası "Sertleşme Farkı" (Diff) & "Karşılaştırmalı Teklif Kartı"
 */
export default function DiffComparePanel({ currentText }) {
  const [mode, setMode] = useState('diff'); // 'diff' | 'offers'
  const [oldText, setOldText] = useState('');
  const [newText, setNewText] = useState(currentText || '');
  const [labelA, setLabelA] = useState('Teklif A');
  const [labelB, setLabelB] = useState('Teklif B');

  const diff = useMemo(() => {
    if (mode !== 'diff' || (!oldText.trim() && !newText.trim())) return null;
    return compareContractVersions(oldText, newText);
  }, [mode, oldText, newText]);

  const offerComparison = useMemo(() => {
    if (mode !== 'offers' || (!oldText.trim() && !newText.trim())) return null;
    return compareTwoOffers(oldText, newText, labelA || 'Teklif A', labelB || 'Teklif B');
  }, [mode, oldText, newText, labelA, labelB]);

  const formatDelta = (delta) => (delta > 0 ? `+${delta}` : `${delta}`);

  return (
    <div className="h-full overflow-y-auto p-3.5 space-y-3.5">
      {/* Mod Seçici: Sertleşme Farkı vs Karşılaştırmalı Teklif Kartı */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div
          className="inline-flex rounded-lg p-0.5 border"
          style={{ backgroundColor: 'var(--sk-bg)', borderColor: 'var(--sk-border)' }}
        >
          <button
            type="button"
            onClick={() => setMode('diff')}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer"
            style={{
              backgroundColor: mode === 'diff' ? 'var(--sk-hover)' : 'transparent',
              color: mode === 'diff' ? 'var(--sk-text-strong)' : 'var(--sk-muted)',
            }}
          >
            <GitCompare className="w-3.5 h-3.5" />
            Sertleşme Farkı (Diff)
          </button>
          <button
            type="button"
            onClick={() => setMode('offers')}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer"
            style={{
              backgroundColor: mode === 'offers' ? 'var(--sk-hover)' : 'transparent',
              color: mode === 'offers' ? 'var(--sk-text-strong)' : 'var(--sk-muted)',
            }}
          >
            <Scale className="w-3.5 h-3.5" />
            Teklif Karşılaştır
          </button>
        </div>

        {currentText && !newText && (
          <button
            type="button"
            onClick={() => setNewText(currentText)}
            className="text-[11px] hover:underline cursor-pointer"
            style={{ color: 'var(--sk-accent-soft)' }}
          >
            Mevcut metni sağ kutuya aktar
          </button>
        )}
      </div>

      {/* İkili Metin Girişi */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div className="space-y-1">
          {mode === 'offers' ? (
            <input
              type="text"
              value={labelA}
              onChange={(e) => setLabelA(e.target.value)}
              className="w-full bg-transparent text-[11px] font-semibold focus:outline-none border-b pb-0.5"
              style={{ color: 'var(--sk-text-strong)', borderColor: 'var(--sk-border)' }}
            />
          ) : (
            <label className="text-[11px] font-medium" style={{ color: 'var(--sk-muted)' }}>
              Eski Sürüm
            </label>
          )}
          <textarea
            value={oldText}
            onChange={(e) => setOldText(e.target.value)}
            placeholder={
              mode === 'offers'
                ? '1. kira, abonelik veya iş teklifi metnini yapıştırın...'
                : 'Önceki sözleşme metnini yapıştırın...'
            }
            rows={5}
            spellCheck={false}
            className="w-full rounded-lg border p-2.5 text-xs focus:outline-none resize-none"
            style={{
              backgroundColor: 'var(--sk-bg)',
              borderColor: 'var(--sk-border)',
              color: 'var(--sk-text)',
            }}
          />
        </div>

        <div className="space-y-1">
          {mode === 'offers' ? (
            <input
              type="text"
              value={labelB}
              onChange={(e) => setLabelB(e.target.value)}
              className="w-full bg-transparent text-[11px] font-semibold focus:outline-none border-b pb-0.5"
              style={{ color: 'var(--sk-text-strong)', borderColor: 'var(--sk-border)' }}
            />
          ) : (
            <label className="text-[11px] font-medium" style={{ color: 'var(--sk-muted)' }}>
              Yeni Sürüm
            </label>
          )}
          <textarea
            value={newText}
            onChange={(e) => setNewText(e.target.value)}
            placeholder={
              mode === 'offers'
                ? '2. teklif metnini yapıştırın...'
                : 'Güncellenen yeni sözleşme metnini yapıştırın...'
            }
            rows={5}
            spellCheck={false}
            className="w-full rounded-lg border p-2.5 text-xs focus:outline-none resize-none"
            style={{
              backgroundColor: 'var(--sk-bg)',
              borderColor: 'var(--sk-border)',
              color: 'var(--sk-text)',
            }}
          />
        </div>
      </div>

      {/* MOD 1: SERTLEŞME FARKI (DIFF) */}
      {mode === 'diff' && diff && (
        <div className="space-y-3">
          {/* Skor + Kırmızı + Sertleşme Özeti */}
          <div className="grid grid-cols-3 gap-2">
            <div
              className="px-2.5 py-2 rounded-lg border space-y-0.5"
              style={{ backgroundColor: 'var(--sk-bg)', borderColor: 'var(--sk-border)' }}
            >
              <span className="text-[10px]" style={{ color: 'var(--sk-muted)' }}>
                Tuzak Skoru
              </span>
              <div
                className="text-xs font-mono-tabular font-semibold flex items-center gap-1"
                style={{
                  color:
                    diff.scoreDelta > 0
                      ? 'var(--sk-red)'
                      : diff.scoreDelta < 0
                      ? 'var(--sk-green)'
                      : 'var(--sk-muted)',
                }}
              >
                {diff.scoreDelta > 0 ? (
                  <TrendingUp className="w-3.5 h-3.5" />
                ) : diff.scoreDelta < 0 ? (
                  <TrendingDown className="w-3.5 h-3.5" />
                ) : (
                  <Minus className="w-3.5 h-3.5" />
                )}
                {diff.oldScore} → {diff.newScore} ({formatDelta(diff.scoreDelta)})
              </div>
            </div>

            <div
              className="px-2.5 py-2 rounded-lg border space-y-0.5"
              style={{ backgroundColor: 'var(--sk-bg)', borderColor: 'var(--sk-border)' }}
            >
              <span className="text-[10px]" style={{ color: 'var(--sk-muted)' }}>
                Kırmızı Madde
              </span>
              <div
                className="text-xs font-mono-tabular font-semibold"
                style={{ color: diff.redDelta > 0 ? 'var(--sk-red)' : 'var(--sk-green)' }}
              >
                {diff.oldRed} → {diff.newRed} ({formatDelta(diff.redDelta)})
              </div>
            </div>

            <div
              className="px-2.5 py-2 rounded-lg border space-y-0.5"
              style={{ backgroundColor: 'var(--sk-bg)', borderColor: 'var(--sk-border)' }}
            >
              <span className="text-[10px]" style={{ color: 'var(--sk-muted)' }}>
                Sertleşme Türü
              </span>
              <div className="text-[11px] font-mono-tabular" style={{ color: 'var(--sk-amber)' }}>
                Hak:{diff.hardeningCounts.hakDaraltan} · Süre:{diff.hardeningCounts.sureUzatan} ·
                Ücret:{diff.hardeningCounts.ucretCezaArtiran}
              </div>
            </div>
          </div>

          {/* Sayısal Sertleşmeler (Tutar/Süre/İhbar Artışı) */}
          {diff.numericShifts.length > 0 && (
            <div className="space-y-1.5">
              {diff.numericShifts.map((shift, i) => (
                <div
                  key={i}
                  className="px-3 py-2 rounded-lg border text-xs flex items-center justify-between gap-2"
                  style={{
                    backgroundColor: 'var(--sk-amber-bg)',
                    borderColor: 'var(--sk-amber-border)',
                    color: 'var(--sk-text)',
                  }}
                >
                  <span>{shift.detail}</span>
                  <span
                    className="text-[10px] font-semibold px-1.5 py-0.5 rounded shrink-0"
                    style={{ color: 'var(--sk-amber)' }}
                  >
                    {shift.label}
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* Yeni Eklenen Sertleştirici Maddeler */}
          <div className="space-y-2">
            <div
              className="text-[11px] font-semibold uppercase tracking-wider"
              style={{ color: 'var(--sk-muted)' }}
            >
              Yeni Eklenen Sertleştirici Maddeler ({diff.newlyAddedRisks.length})
            </div>

            {diff.newlyAddedRisks.length === 0 ? (
              <div
                className="p-3 rounded-lg border text-xs"
                style={{
                  backgroundColor: 'var(--sk-green-bg)',
                  borderColor: 'var(--sk-green-border)',
                  color: 'var(--sk-green)',
                }}
              >
                Yeni sürümde hak daraltan veya risk ekleyen yeni madde tespit edilmedi.
              </div>
            ) : (
              diff.newlyAddedRisks.map((risk) => (
                <div
                  key={risk.id}
                  className="p-3 rounded-lg border space-y-1.5"
                  style={{
                    backgroundColor: 'var(--sk-red-bg)',
                    borderColor: 'var(--sk-red-border)',
                  }}
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span
                      className="inline-flex items-center gap-1 text-[11px] font-semibold"
                      style={{ color: 'var(--sk-red)' }}
                    >
                      <AlertOctagon className="w-3.5 h-3.5 shrink-0" />+ {risk.categoryLabel}
                    </span>
                    <span
                      className="px-1.5 py-0.5 rounded text-[10px] font-semibold border"
                      style={{
                        borderColor: 'var(--sk-amber-border)',
                        color: 'var(--sk-amber)',
                      }}
                    >
                      {risk.hardening.label}
                    </span>
                  </div>
                  <p
                    className="text-xs pl-2.5 border-l-2"
                    style={{ borderColor: 'var(--sk-red)', color: 'var(--sk-muted)' }}
                  >
                    “{risk.originalSentence}”
                  </p>
                  <p className="text-xs" style={{ color: 'var(--sk-text)' }}>
                    {risk.plainTurkish}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* MOD 2: KARŞILAŞTIRMALI TEKLİF KARTI */}
      {mode === 'offers' && offerComparison && (
        <div className="space-y-3">
          <div
            className="px-3 py-2 rounded-lg border flex items-center gap-2 text-xs font-medium"
            style={{
              backgroundColor: 'var(--sk-green-bg)',
              borderColor: 'var(--sk-green-border)',
              color: 'var(--sk-green)',
            }}
          >
            <Award className="w-4 h-4 shrink-0" />
            <span>
              {offerComparison.recommended === 'tie'
                ? 'İki teklif benzer risk skoruna sahip; maliyet ve iptal koşullarını karşılaştırın.'
                : `${
                    offerComparison.recommended === 'A'
                      ? offerComparison.offerA.label
                      : offerComparison.offerB.label
                  }, ${offerComparison.scoreDiff} puan daha düşük Gizli Tuzak Skoruyla daha dengeli görünüyor.`}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            {[
              { side: 'A', data: offerComparison.offerA },
              { side: 'B', data: offerComparison.offerB },
            ].map(({ side, data }) => {
              const r = data.result;
              const isWinner = offerComparison.recommended === side;
              return (
                <div
                  key={side}
                  className="p-3 rounded-lg border space-y-2"
                  style={{
                    backgroundColor: 'var(--sk-bg)',
                    borderColor: isWinner ? 'var(--sk-green)' : 'var(--sk-border)',
                  }}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span
                      className="text-xs font-semibold truncate"
                      style={{ color: 'var(--sk-text-strong)' }}
                    >
                      {data.label}
                    </span>
                    <span
                      className="font-mono-tabular text-xs font-bold px-1.5 py-0.5 rounded"
                      style={{
                        backgroundColor:
                          r.trapScore.level === 'high'
                            ? 'var(--sk-red-bg)'
                            : r.trapScore.level === 'medium'
                            ? 'var(--sk-amber-bg)'
                            : 'var(--sk-green-bg)',
                        color:
                          r.trapScore.level === 'high'
                            ? 'var(--sk-red)'
                            : r.trapScore.level === 'medium'
                            ? 'var(--sk-amber)'
                            : 'var(--sk-green)',
                      }}
                    >
                      {r.trapScore.score}/100
                    </span>
                  </div>

                  <dl className="space-y-1.5 text-[11px]">
                    <div className="flex justify-between gap-2">
                      <dt style={{ color: 'var(--sk-muted)' }}>Aylık / Toplam:</dt>
                      <dd
                        className="font-mono-tabular truncate"
                        style={{ color: 'var(--sk-text)' }}
                      >
                        {r.moneyAndDates.monthlyCost || 'Belirtilmemiş'}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt style={{ color: 'var(--sk-muted)' }}>Sürpriz Ceza:</dt>
                      <dd
                        className="font-mono-tabular truncate"
                        style={{ color: 'var(--sk-text)' }}
                      >
                        {r.moneyAndDates.extraFees || 'Yok / Belirtilmemiş'}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt style={{ color: 'var(--sk-muted)' }}>İptal Penceresi:</dt>
                      <dd
                        className="font-mono-tabular truncate"
                        style={{ color: 'var(--sk-text)' }}
                      >
                        {r.moneyAndDates.cancelDeadline || 'Belirtilmemiş'}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt style={{ color: 'var(--sk-muted)' }}>Risk / Muallak:</dt>
                      <dd className="font-mono-tabular" style={{ color: 'var(--sk-text)' }}>
                        {r.redCount} K · {r.yellowCount} S · {r.vagueExpressions.length} M
                      </dd>
                    </div>
                  </dl>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {!diff && !offerComparison && (
        <div
          className="p-3 rounded-lg border text-xs"
          style={{
            backgroundColor: 'var(--sk-bg)',
            borderColor: 'var(--sk-border)',
            color: 'var(--sk-muted)',
          }}
        >
          {mode === 'diff'
            ? 'Eski ve yeni sözleşme sürümlerini yapıştırarak hak daraltan, süre uzatan ve ücret/ceza artıran satırları anında görün.'
            : 'İki farklı kira, abonelik veya iş teklifini yan yana yapıştırıp sürpriz maliyet ve Gizli Tuzak Skoru farkını kıyaslayın.'}
        </div>
      )}
    </div>
  );
}
