import { useState } from 'react';
import {
  ShieldCheck,
  ArrowRight,
  CheckCircle2,
  ArrowDown,
  Copy,
  Check,
  Shield,
} from 'lucide-react';
import { PRIMARY_SCENARIOS } from '../data/scenarios';
import { formatRevisionEmail } from '../engine/analyzer';
import Logo from './Logo';
import RiskCard from './RiskCard';
import MoneyDateGrid from './MoneyDateGrid';
import MissingProtectionsCard from './MissingProtectionsCard';
import PreSignChecklist from './PreSignChecklist';
import QuestionsSection from './QuestionsSection';

const RISK_LEVEL_UI = {
  high: {
    label: 'Yüksek Risk',
    classes: 'bg-[#E06C75]/10 text-[#E06C75] border-[#E06C75]/25',
    dot: 'bg-[#E06C75]',
  },
  medium: {
    label: 'Orta Risk',
    classes: 'bg-[#D6A84F]/10 text-[#D6A84F] border-[#D6A84F]/25',
    dot: 'bg-[#D6A84F]',
  },
  low: {
    label: 'Düşük Risk',
    classes: 'bg-[#5FB38B]/10 text-[#5FB38B] border-[#5FB38B]/25',
    dot: 'bg-[#5FB38B]',
  },
};

/**
 * Sağ Panel (%55):
 * - Yapışkan (sticky) ince özet çubuğu ("3 Kırmızı · 1 Sarı · Mobil Gizlilik" + Sorulara Git + Taslağı Kopyala)
 * - Gizlilik metinlerinde tek satırlık İzin Matrisi şeridi (Konum · Rehber · Reklam/Profilleme · Saklama)
 * - Risk kartları, Koruyucu maddeler, Para & Tarih, Metinde Ne Eksik?, Kontrol Listesi, Sorular & E-posta Taslağı
 */
export default function RightPanel({
  result,
  onSelectScenario,
  focusedFindingId,
  onFocusFinding,
}) {
  const [quickCopied, setQuickCopied] = useState(false);

  if (!result || result.isEmpty) {
    return (
      <section className="w-[55%] h-full overflow-y-auto bg-[#0E1117] p-8 flex items-center justify-center">
        <div className="max-w-lg w-full text-center space-y-6">
          <div className="mx-auto flex items-center justify-center">
            <Logo className="w-14 h-14" />
          </div>

          <div className="space-y-2">
            <h2 className="text-lg font-semibold text-[#E2E8F0] tracking-tight">
              Riskli maddeleri 3 saniyede yakalayın
            </h2>
            <p className="text-sm text-[#8B95A5] leading-relaxed">
              Sözleşmenin tamamını özetlemek yerine; tek taraflı yetkileri, cezai şartları,
              otomatik yenileme tuzaklarını ve gizlilik risklerini ayıklayıp sade Türkçeye
              çeviriyoruz.
            </p>
          </div>

          <div className="p-4 rounded-xl bg-[#151B24] border border-[#232C3B] text-left space-y-2.5">
            <div className="text-xs font-medium text-[#8B95A5] px-1">
              Hemen denemek için bir hazır senaryo seçin:
            </div>
            <div className="space-y-2">
              {PRIMARY_SCENARIOS.map((sc) => (
                <button
                  key={sc.id}
                  type="button"
                  onClick={() => onSelectScenario(sc)}
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#0E1117] hover:bg-[#1A2230] border border-[#232C3B] hover:border-[#324056] transition-colors flex items-center justify-between gap-3 cursor-pointer group"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-[#D6DCE5] truncate">{sc.label}</div>
                    <div className="text-xs text-[#7E8A9B] truncate">{sc.description}</div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-[#667285] group-hover:text-[#7AA2C9] transition-colors shrink-0" />
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-center gap-5 text-xs text-[#6E7889] flex-wrap">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#5FB38B]" />
              Sunucusuz & Çevrimdışı
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#5FB38B]" />
              PDF & Ekran Görüntüsü OCR
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#5FB38B]" />
              Veri Dışarı Çıkmaz
            </span>
          </div>
        </div>
      </section>
    );
  }

  const riskUi = RISK_LEVEL_UI[result.overallRisk] || RISK_LEVEL_UI.low;
  const protectiveClauses = result.protectiveClauses || [];
  const hasQuestions = result.questions && result.questions.length > 0;

  const handleJumpToQuestions = () => {
    const el = document.getElementById('questions-section');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleQuickCopyDraft = async () => {
    const draft = formatRevisionEmail(result, 'email');
    if (!draft) return;
    try {
      await navigator.clipboard.writeText(draft);
      setQuickCopied(true);
      setTimeout(() => setQuickCopied(false), 1800);
    } catch {
      // Sessiz geç
    }
  };

  return (
    <section className="w-[55%] h-full overflow-y-auto bg-[#0E1117] px-6 pt-4 pb-12 space-y-5">
      {/* Yapışkan (Sticky) İnce Özet Çubuğu */}
      <div className="sticky top-0 z-20 px-3.5 py-2.5 rounded-xl bg-[#151B24]/95 backdrop-blur-md border border-[#232C3B] flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs min-w-0">
          <span className="font-mono-tabular font-semibold text-[#E06C75] shrink-0">
            {result.redCount} Kırmızı
          </span>
          <span className="text-[#4C5666]">·</span>
          <span className="font-mono-tabular font-semibold text-[#D6A84F] shrink-0">
            {result.yellowCount} Sarı
          </span>
          {result.contractType && (
            <>
              <span className="text-[#4C5666] hidden sm:inline">·</span>
              <span className="text-[#9AA4B2] truncate hidden sm:inline">
                {result.contractType.label}
              </span>
            </>
          )}
          <span
            className={`ml-1 inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium border shrink-0 ${riskUi.classes}`}
          >
            <span className={`w-1.5 h-1.5 rounded-full ${riskUi.dot}`} />
            {riskUi.label}
          </span>
        </div>

        {hasQuestions && (
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleJumpToQuestions}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium text-[#9AA4B2] hover:text-[#D6DCE5] bg-transparent hover:bg-[#1C2432] border border-[#232C3B] transition-colors cursor-pointer whitespace-nowrap"
            >
              <ArrowDown className="w-3 h-3" />
              Sorulara Git
            </button>
            <button
              type="button"
              onClick={handleQuickCopyDraft}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                quickCopied
                  ? 'bg-[#5FB38B]/10 text-[#5FB38B] border-[#5FB38B]/30'
                  : 'text-[#A7C5E8] hover:text-[#D6DCE5] bg-transparent hover:bg-[#1C2432] border-[#232C3B]'
              }`}
            >
              {quickCopied ? (
                <>
                  <Check className="w-3 h-3 text-[#5FB38B]" />
                  Kopyalandı
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3" />
                  Taslağı Kopyala
                </>
              )}
            </button>
          </div>
        )}
      </div>

      {/* İzin Matrisi Şeridi (Yalnızca gizlilik / izin metinlerinde) */}
      {result.permissionMatrix && (
        <div className="px-3.5 py-2.5 rounded-xl bg-[#151B24] border border-[#232C3B] flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#7E8A9B] shrink-0">
            <Shield className="w-3.5 h-3.5 text-[#7AA2C9]" />
            <span>İzin Matrisi:</span>
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            {result.permissionMatrix.map((perm) => {
              const active = Boolean(perm.findingId);
              return (
                <button
                  key={perm.id}
                  type="button"
                  disabled={!active}
                  onClick={() => active && onFocusFinding?.(perm.findingId)}
                  title={active ? `${perm.label} maddesine git` : `${perm.label} riski bulunmadı`}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium border transition-colors ${
                    active
                      ? 'bg-[#E06C75]/8 hover:bg-[#E06C75]/15 text-[#E8B4B8] border-[#E06C75]/25 cursor-pointer'
                      : 'bg-[#0E1117]/60 text-[#667285] border-[#232C3B] cursor-default'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      active ? 'bg-[#E06C75]' : 'bg-[#4C5666]'
                    }`}
                  />
                  {perm.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* BÖLÜM 1: KIRMIZI & SARI MADDELER */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[#7E8A9B]">
            1. Kırmızı & Sarı Maddeler ({result.findings.length})
          </h2>
          <span className="text-[11px] text-[#667285] truncate">
            Önce yüksek riskli maddeler listelenir
          </span>
        </div>

        {result.findings.length === 0 ? (
          <div className="p-5 rounded-xl bg-[#151B24] border border-[#5FB38B]/25 flex items-start gap-3">
            <ShieldCheck className="w-5 h-5 text-[#5FB38B] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h3 className="text-sm font-medium text-[#A8D5BE]">
                Riskli veya tuzak madde tespit edilmedi
              </h3>
              <p className="text-xs text-[#8B95A5] leading-relaxed">
                Cümle bazlı polarite ve olumsuzluk analizinde tek taraflı yetki, cezai şart,
                otomatik yenileme veya üçüncü taraf veri paylaşımı yükümlülüğüne rastlanmadı.
              </p>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            {result.findings.map((finding) => (
              <RiskCard
                key={finding.id}
                finding={finding}
                isFocused={focusedFindingId === finding.id}
              />
            ))}
          </div>
        )}
      </section>

      {/* KORUYUCU / KULLANICI LEHİNE MADDELER */}
      {protectiveClauses.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[#5FB38B]">
              Koruyucu / Kullanıcı Lehine Maddeler ({protectiveClauses.length})
            </h2>
            <span className="text-[11px] text-[#667285]">Risk sayacına dahil edilmez</span>
          </div>
          <div className="flex flex-col gap-4">
            {protectiveClauses.map((clause) => (
              <RiskCard
                key={clause.id}
                finding={clause}
                isFocused={focusedFindingId === clause.id}
              />
            ))}
          </div>
        </section>
      )}

      {/* BÖLÜM 2: PARA & TARİH KARTI */}
      <MoneyDateGrid moneyAndDates={result.moneyAndDates} />

      {/* METİNDE NE EKSİK? */}
      <MissingProtectionsCard items={result.missingProtections} />

      {/* İMZA ÖNCESİ 3 MADDELİK KONTROL LİSTESİ */}
      <PreSignChecklist contractType={result.contractType} />

      {/* BÖLÜM 3: KARŞI TARAFA SORULACAK SORULAR + E-POSTA / WHATSAPP TASLAĞI */}
      <div id="questions-section" className="scroll-mt-16">
        <QuestionsSection questions={result.questions} result={result} />
      </div>
    </section>
  );
}
