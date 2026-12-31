import { useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  ShieldCheck,
  ChevronDown,
  Scale,
  Ban,
  RefreshCw,
  EyeOff,
  HelpCircle,
  PenLine,
  Copy,
  Check,
} from 'lucide-react';

const CATEGORY_ICON = {
  unilateral: Scale,
  penalty: Ban,
  renewal: RefreshCw,
  privacy: EyeOff,
  protective: ShieldCheck,
};

/**
 * Tekil Madde Kartı
 * - Sol <-> Sağ atlama için data-finding-id ve 1.5sn odak çerçevesi (isFocused)
 * - "Bunu kabul edersem ne olur?" ve "Bunun yerine ne yazılmalı?" ghost aksiyonları
 */
export default function RiskCard({ finding, isFocused = false }) {
  const [expanded, setExpanded] = useState(false);
  const [showProposal, setShowProposal] = useState(false);
  const [proposalCopied, setProposalCopied] = useState(false);
  const [showWhy, setShowWhy] = useState(false);

  const isHigh = finding.severity === 'high';
  const isSafe = finding.severity === 'safe';
  const CategoryIcon = CATEGORY_ICON[finding.category] || AlertTriangle;

  const badgeClasses = isHigh
    ? 'bg-[#E06C75]/10 text-[#E06C75] border border-[#E06C75]/20'
    : isSafe
    ? 'bg-[#5FB38B]/10 text-[#5FB38B] border border-[#5FB38B]/20'
    : 'bg-[#D6A84F]/10 text-[#D6A84F] border border-[#D6A84F]/20';

  const quoteBorder = isHigh
    ? 'border-l-[#E06C75]/55'
    : isSafe
    ? 'border-l-[#5FB38B]/55'
    : 'border-l-[#D6A84F]/55';

  const expandedBoxClasses = isHigh
    ? 'bg-[#E06C75]/8 border-[#E06C75]/20 text-[#D6DCE5]'
    : isSafe
    ? 'bg-[#5FB38B]/8 border-[#5FB38B]/20 text-[#D6DCE5]'
    : 'bg-[#D6A84F]/8 border-[#D6A84F]/20 text-[#D6DCE5]';

  const levelColor = isHigh
    ? 'text-[#E06C75]'
    : isSafe
    ? 'text-[#5FB38B]'
    : 'text-[#D6A84F]';

  const handleCopyProposal = async () => {
    if (!finding.counterProposal) return;
    try {
      await navigator.clipboard.writeText(finding.counterProposal);
      setProposalCopied(true);
      setTimeout(() => setProposalCopied(false), 1800);
    } catch {
      // Clipboard engellenirse sessiz geç
    }
  };

  return (
    <article
      data-finding-id={finding.id}
      className={`rounded-xl p-5 space-y-3.5 border transition-all duration-300 ${
        isFocused
          ? 'bg-[#1B2433] border-[#7AA2C9]/70 ring-2 ring-[#7AA2C9]/45'
          : 'bg-[#151B24] border-[#232C3B] hover:border-[#2E3A4D]'
      }`}
    >
      {/* Üst Tek Satır Meta: Kategori + Seviye + "Neden?" */}
      <div className="flex items-center justify-between gap-3">
        <span
          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-xs font-medium ${badgeClasses}`}
        >
          <CategoryIcon className="w-3.5 h-3.5 shrink-0" />
          {finding.categoryLabel}
        </span>

        <div className="flex items-center gap-2.5 shrink-0">
          <span className={`inline-flex items-center gap-1 text-[11px] font-medium ${levelColor}`}>
            {isHigh ? (
              <>
                <AlertOctagon className="w-3.5 h-3.5" />
                Yüksek Risk
              </>
            ) : isSafe ? (
              <>
                <ShieldCheck className="w-3.5 h-3.5" />
                Koruyucu Madde
              </>
            ) : (
              <>
                <AlertTriangle className="w-3.5 h-3.5" />
                Dikkat
              </>
            )}
          </span>

          {finding.triggerReason && (
            <div
              className="relative"
              onMouseEnter={() => setShowWhy(true)}
              onMouseLeave={() => setShowWhy(false)}
            >
              <button
                type="button"
                onClick={() => setShowWhy((prev) => !prev)}
                onFocus={() => setShowWhy(true)}
                onBlur={() => setShowWhy(false)}
                aria-label="Bu maddenin neden işaretlendiğini gör"
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] text-[#7E8A9B] hover:text-[#D6DCE5] border border-transparent hover:border-[#232C3B] transition-colors cursor-pointer"
              >
                <HelpCircle className="w-3 h-3" />
                Neden?
              </button>

              {showWhy && (
                <div
                  role="tooltip"
                  className="absolute right-0 top-full mt-1.5 z-30 w-64 p-3 rounded-lg bg-[#0E1117] border border-[#232C3B] shadow-xl text-left animate-slide-down"
                >
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[#7AA2C9] mb-1">
                    {finding.triggerReason.ruleLabel}
                  </div>
                  <p className="text-[11px] text-[#A8B3C2] leading-relaxed">
                    {finding.triggerReason.summary}
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Sade Alıntı Bloğu */}
      <blockquote
        className={`pl-3 border-l-2 ${quoteBorder} text-xs leading-relaxed text-[#8B95A5]`}
      >
        “{finding.originalSentence}”
      </blockquote>

      {/* Sade Türkçesi */}
      <div className="space-y-1">
        <span className="block text-[10px] font-semibold uppercase tracking-widest text-[#7E8A9B]">
          Sade Türkçesi
        </span>
        <p className="text-sm font-normal text-[#D6DCE5] leading-relaxed">
          {finding.plainTurkish}
        </p>
      </div>

      {/* Aksiyon Satırı: "Bunu kabul edersem ne olur?" + "Bunun yerine ne yazılmalı?" */}
      <div className="pt-0.5 space-y-2.5">
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            aria-expanded={expanded}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
              expanded
                ? 'bg-[#1C2432] text-[#D6DCE5] border-[#303C50]'
                : 'bg-transparent hover:bg-[#1A2230] text-[#9AA4B2] hover:text-[#D6DCE5] border-[#232C3B]'
            }`}
          >
            <span>Bunu kabul edersem ne olur?</span>
            <ChevronDown
              className={`w-3.5 h-3.5 transition-transform duration-200 ${
                expanded ? 'rotate-180' : ''
              }`}
            />
          </button>

          {finding.counterProposal && (
            <button
              type="button"
              onClick={() => setShowProposal((prev) => !prev)}
              aria-expanded={showProposal}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                showProposal
                  ? 'bg-[#5FB38B]/12 text-[#A8D5BE] border-[#5FB38B]/30'
                  : 'bg-transparent hover:bg-[#1A2230] text-[#9AA4B2] hover:text-[#D6DCE5] border-[#232C3B]'
              }`}
            >
              <PenLine className="w-3.5 h-3.5 text-[#5FB38B]" />
              <span>Bunun yerine ne yazılmalı?</span>
            </button>
          )}
        </div>

        {expanded && (
          <div
            className={`p-3.5 rounded-lg border text-xs leading-relaxed animate-slide-down ${expandedBoxClasses}`}
          >
            <span className="block mb-1 text-[10px] font-semibold uppercase tracking-widest text-[#8B95A5]">
              {isSafe ? 'Koruyucu Etki' : 'Gerçek Hayat Senaryosu'}
            </span>
            {finding.consequence}
          </div>
        )}

        {showProposal && finding.counterProposal && (
          <div className="p-3.5 rounded-lg border bg-[#5FB38B]/8 border-[#5FB38B]/25 text-xs leading-relaxed text-[#D6DCE5] animate-slide-down">
            <div className="flex items-center justify-between gap-2 mb-1">
              <span className="text-[10px] font-semibold uppercase tracking-widest text-[#5FB38B]">
                Karşı Öneri / Revize Cümlesi
              </span>
              <button
                type="button"
                onClick={handleCopyProposal}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] text-[#9AA4B2] hover:text-[#D6DCE5] border border-[#232C3B] hover:border-[#344257] transition-colors cursor-pointer"
              >
                {proposalCopied ? (
                  <>
                    <Check className="w-3 h-3 text-[#5FB38B]" />
                    Kopyalandı
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" />
                    Kopyala
                  </>
                )}
              </button>
            </div>
            <p className="text-[#D6DCE5]">{finding.counterProposal}</p>
          </div>
        )}
      </div>
    </article>
  );
}
