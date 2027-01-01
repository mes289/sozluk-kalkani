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
  Crosshair,
  MessageCircleQuestion,
  Gavel,
  Flame,
} from 'lucide-react';
import { USER_DECISIONS } from '../utils/decisionStorage';

const CATEGORY_ICON = {
  unilateral: Scale,
  penalty: Ban,
  renewal: RefreshCw,
  privacy: EyeOff,
  jurisdiction: Gavel,
  protective: ShieldCheck,
};

/**
 * Erişilebilir, Ferah Risk Kartı + 3 Kademeli Pazarlık Masası
 * - Yalnızca renge bağlı kalmaz: sol çizgi biçimi (düz=Yüksek, kesikli=Dikkat, noktalı=Güvenli) + ikon
 * - "Bunun yerine ne yazılmalı?" paneli: İdeal Revize · Orta Yol · Kırmızı Çizgi + zorluk etiketi
 */
export default function RiskCard({
  finding,
  isFocused = false,
  isKeyboardActive = false,
  onLocateEvidence,
  decision = null,
  onChangeDecision,
  presentationMode = false,
}) {
  const [expanded, setExpanded] = useState(false);
  const [showProposal, setShowProposal] = useState(false);
  const [copiedTierKey, setCopiedTierKey] = useState(null);
  const [questionCopied, setQuestionCopied] = useState(false);
  const [showWhy, setShowWhy] = useState(false);

  const isHigh = finding.severity === 'high';
  const isSafe = finding.severity === 'safe';
  const CategoryIcon = CATEGORY_ICON[finding.category] || AlertTriangle;

  const toneColor = isHigh
    ? 'var(--sk-red)'
    : isSafe
    ? 'var(--sk-green)'
    : 'var(--sk-amber)';
  const toneBg = isHigh
    ? 'var(--sk-red-bg)'
    : isSafe
    ? 'var(--sk-green-bg)'
    : 'var(--sk-amber-bg)';

  const copyText = async (txt, keyOrSetter) => {
    if (!txt) return;
    try {
      await navigator.clipboard.writeText(txt);
      if (typeof keyOrSetter === 'function') {
        keyOrSetter(true);
        setTimeout(() => keyOrSetter(false), 1800);
      } else {
        setCopiedTierKey(keyOrSetter);
        setTimeout(() => setCopiedTierKey(null), 1800);
      }
    } catch {
      // Sessiz geç
    }
  };

  const tiers =
    finding.negotiationTiers && finding.negotiationTiers.length > 0
      ? finding.negotiationTiers
      : finding.counterProposal
      ? [
          {
            tier: 'ideal',
            label: 'Önerilen Revize',
            difficulty: 'Kolay Kabul Edilir',
            tone: 'green',
            text: finding.counterProposal,
          },
        ]
      : [];

  return (
    <article
      data-finding-id={finding.id}
      className={`rounded-xl sk-card-pad space-y-3.5 transition-all duration-300 ${
        isFocused ? 'sk-evidence-pulse' : ''
      }`}
      style={{
        backgroundColor: 'var(--sk-surface)',
        border: `var(--sk-border-w) solid ${
          isKeyboardActive
            ? 'var(--sk-accent-soft)'
            : finding.isRedLine
            ? 'var(--sk-red-border)'
            : 'var(--sk-border)'
        }`,
        borderLeft: `3.5px ${isHigh ? 'solid' : isSafe ? 'dotted' : 'dashed'} ${toneColor}`,
      }}
    >
      {/* Üst Tek Satır Meta */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2 flex-wrap">
          {finding.isRedLine && (
            <span
              title={(finding.matchedRedLines || []).join(' · ')}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold"
              style={{
                backgroundColor: 'var(--sk-red)',
                color: '#ffffff',
              }}
            >
              <Flame className="w-3 h-3 shrink-0" />
              Kırmızı Çizgi
            </span>
          )}

          <span
            className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-xs font-medium"
            style={{ backgroundColor: toneBg, color: toneColor }}
          >
            <CategoryIcon className="w-3.5 h-3.5 shrink-0" />
            {finding.categoryLabel}
          </span>

          {!presentationMode && finding.lineNumber && onLocateEvidence && (
            <button
              type="button"
              onClick={() =>
                onLocateEvidence({
                  findingId: finding.id,
                  lineNumber: finding.lineNumber,
                  start: finding.start,
                })
              }
              title="Belgedeki ilgili satırı göster"
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs font-mono-tabular transition-colors cursor-pointer"
              style={{ color: 'var(--sk-muted)' }}
            >
              <Crosshair className="w-3 h-3" style={{ color: 'var(--sk-accent-soft)' }} />
              Satır {finding.lineNumber}
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span
            className="inline-flex items-center gap-1 text-xs font-semibold"
            style={{ color: toneColor }}
          >
            {isHigh ? (
              <>
                <AlertOctagon className="w-3.5 h-3.5" />
                Yüksek Risk
              </>
            ) : isSafe ? (
              <>
                <ShieldCheck className="w-3.5 h-3.5" />
                Sizi Korur
              </>
            ) : (
              <>
                <AlertTriangle className="w-3.5 h-3.5" />
                Dikkat
              </>
            )}
          </span>

          {!presentationMode && finding.triggerReason && (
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
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs cursor-pointer"
                style={{ color: 'var(--sk-dim)' }}
              >
                <HelpCircle className="w-3.5 h-3.5" />
                Neden?
              </button>

              {showWhy && (
                <div
                  role="tooltip"
                  className="absolute right-0 top-full mt-1.5 z-30 w-64 p-3 rounded-lg border shadow-xl text-left animate-slide-down"
                  style={{
                    backgroundColor: 'var(--sk-bg)',
                    borderColor: 'var(--sk-border-strong)',
                  }}
                >
                  <div
                    className="text-[11px] font-semibold mb-1"
                    style={{ color: 'var(--sk-accent-soft)' }}
                  >
                    {finding.triggerReason.ruleLabel}
                  </div>
                  <p className="text-xs leading-relaxed" style={{ color: 'var(--sk-muted)' }}>
                    {finding.triggerReason.summary}
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Belgeden Alıntı */}
      <blockquote
        onClick={() =>
          onLocateEvidence?.({
            findingId: finding.id,
            lineNumber: finding.lineNumber,
            start: finding.start,
          })
        }
        title={onLocateEvidence ? 'Belgedeki yerine git' : undefined}
        className={`pl-3 border-l-2 text-[13px] leading-relaxed line-clamp-3 ${
          onLocateEvidence ? 'cursor-pointer hover:opacity-90' : ''
        }`}
        style={{ borderColor: toneColor, color: 'var(--sk-muted)' }}
      >
        “{finding.originalSentence}”
      </blockquote>

      {/* Ne Anlama Geliyor? (Büyük, Net, Sade Türkçe) */}
      <div className="space-y-1">
        <span
          className="block text-[11px] font-semibold uppercase tracking-wider"
          style={{ color: 'var(--sk-dim)' }}
        >
          Ne Anlama Geliyor?
        </span>
        <p className="text-[14.5px] font-normal leading-relaxed" style={{ color: 'var(--sk-text-strong)' }}>
          {finding.plainTurkish}
        </p>
      </div>

      {/* Sorulması Gereken Soru */}
      {!presentationMode && finding.suggestedQuestion && !isSafe && (
        <div
          className="px-3.5 py-2.5 rounded-lg flex items-start justify-between gap-2.5"
          style={{ backgroundColor: 'var(--sk-surface-2)' }}
        >
          <div className="flex items-start gap-2 min-w-0">
            <MessageCircleQuestion
              className="w-4 h-4 shrink-0 mt-0.5"
              style={{ color: 'var(--sk-accent-soft)' }}
            />
            <p className="text-[13px] leading-relaxed" style={{ color: 'var(--sk-text)' }}>
              {finding.suggestedQuestion}
            </p>
          </div>
          <button
            type="button"
            onClick={() => copyText(finding.suggestedQuestion, setQuestionCopied)}
            title="Soruyu kopyala"
            className="p-1.5 rounded shrink-0 cursor-pointer"
            style={{ color: questionCopied ? 'var(--sk-green)' : 'var(--sk-muted)' }}
          >
            {questionCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
          </button>
        </div>
      )}

      {/* Madde Bazlı Kullanıcı Karar Etiketleri */}
      {!presentationMode && !isSafe && onChangeDecision && (
        <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
          <span className="text-xs mr-1" style={{ color: 'var(--sk-dim)' }}>
            Kararım:
          </span>
          {USER_DECISIONS.map((opt, idx) => {
            const active = decision === opt.id;
            const optColor =
              opt.tone === 'green'
                ? 'var(--sk-green)'
                : opt.tone === 'amber'
                ? 'var(--sk-amber)'
                : 'var(--sk-red)';
            const optBg =
              opt.tone === 'green'
                ? 'var(--sk-green-bg)'
                : opt.tone === 'amber'
                ? 'var(--sk-amber-bg)'
                : 'var(--sk-red-bg)';

            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChangeDecision(finding.id, active ? null : opt.id)}
                title={`Kısayol: ${idx + 1}`}
                className="px-2.5 py-1 rounded-full text-xs font-medium transition-colors cursor-pointer"
                style={{
                  backgroundColor: active ? optBg : 'var(--sk-surface-2)',
                  color: active ? optColor : 'var(--sk-muted)',
                  border: `1px solid ${active ? optColor : 'transparent'}`,
                }}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      )}

      {/* Aksiyon Satırı */}
      <div className="pt-0.5 space-y-2.5">
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            aria-expanded={expanded}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium sk-btn-ghost cursor-pointer"
            style={
              expanded
                ? { backgroundColor: 'var(--sk-hover)', color: 'var(--sk-text-strong)' }
                : undefined
            }
          >
            <span>Bunu kabul edersem ne olur?</span>
            <ChevronDown
              className={`w-3.5 h-3.5 transition-transform duration-200 ${
                expanded ? 'rotate-180' : ''
              }`}
            />
          </button>

          {tiers.length > 0 && (
            <button
              type="button"
              onClick={() => setShowProposal((prev) => !prev)}
              aria-expanded={showProposal}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium sk-btn-ghost cursor-pointer"
              style={
                showProposal
                  ? { backgroundColor: 'var(--sk-green-bg)', color: 'var(--sk-green)' }
                  : undefined
              }
            >
              <PenLine className="w-3.5 h-3.5" style={{ color: 'var(--sk-green)' }} />
              <span>Pazarlık Masası (3 Öneri)</span>
            </button>
          )}
        </div>

        {expanded && (
          <div
            className="p-3.5 rounded-lg text-[13px] leading-relaxed animate-slide-down"
            style={{ backgroundColor: toneBg, color: 'var(--sk-text-strong)' }}
          >
            <span
              className="block mb-1 text-[11px] font-semibold uppercase tracking-wider"
              style={{ color: 'var(--sk-muted)' }}
            >
              {isSafe ? 'Sizi Nasıl Korur?' : 'Gerçek Hayat Etkisi'}
            </span>
            {finding.consequence}
          </div>
        )}

        {/* 3 Kademeli Pazarlık Masası: İdeal Revize · Orta Yol · Kırmızı Çizgi */}
        {showProposal && tiers.length > 0 && (
          <div
            className="p-3.5 rounded-xl space-y-2.5 animate-slide-down"
            style={{
              backgroundColor: 'var(--sk-surface-2)',
              border: 'var(--sk-border-w) solid var(--sk-border)',
            }}
          >
            <div className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--sk-green)' }}>
              Karşı Tarafa Önerebileceğiniz 3 Seçenek
            </div>
            <div className="space-y-2">
              {tiers.map((tier) => {
                const tColor =
                  tier.tone === 'green'
                    ? 'var(--sk-green)'
                    : tier.tone === 'amber'
                    ? 'var(--sk-amber)'
                    : 'var(--sk-red)';
                const tBg =
                  tier.tone === 'green'
                    ? 'var(--sk-green-bg)'
                    : tier.tone === 'amber'
                    ? 'var(--sk-amber-bg)'
                    : 'var(--sk-red-bg)';
                const isEasy = tier.difficulty === 'Kolay Kabul Edilir';
                const isCopied = copiedTierKey === tier.tier;

                return (
                  <div
                    key={tier.tier}
                    className="p-3 rounded-lg space-y-1.5"
                    style={{ backgroundColor: 'var(--sk-surface)' }}
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className="px-2 py-0.5 rounded text-[11px] font-semibold"
                          style={{ backgroundColor: tBg, color: tColor }}
                        >
                          {tier.label}
                        </span>
                        <span
                          className="px-2 py-0.5 rounded-full text-[10.5px] font-medium"
                          style={{
                            backgroundColor: isEasy ? 'var(--sk-green-bg)' : 'var(--sk-amber-bg)',
                            color: isEasy ? 'var(--sk-green)' : 'var(--sk-amber)',
                          }}
                        >
                          {tier.difficulty}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => copyText(tier.text, tier.tier)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] rounded cursor-pointer"
                        style={{ color: isCopied ? 'var(--sk-green)' : 'var(--sk-muted)' }}
                      >
                        {isCopied ? (
                          <>
                            <Check className="w-3 h-3" />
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
                    <p className="text-[13px] leading-relaxed" style={{ color: 'var(--sk-text)' }}>
                      {tier.text}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </article>
  );
}
