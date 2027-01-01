import { useEffect, useState } from 'react';
import { ShieldCheck, AlertTriangle, Plus, Trash2, X, CheckCircle2 } from 'lucide-react';

const SHIELD_QUESTIONS_KEY = 'sozluk_kalkani_sign_shield_questions_v1';

const DEFAULT_GATE_QUESTIONS = [
  'Toplam maliyeti, varsa ek ücretleri ve cayma tutarını net olarak gördüm.',
  'Sözlü verilen tüm vaatlerin yazılı metinde de yer aldığını kontrol ettim.',
  'Son iptal / cayma tarihini takvimime veya notlarıma kaydettim.',
];

function loadCustomGateQuestions() {
  try {
    const raw = localStorage.getItem(SHIELD_QUESTIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((s) => typeof s === 'string' && s.trim()) : [];
  } catch {
    return [];
  }
}

/**
 * İmza Anı "60 Saniye Kalkanı"
 * Dışa aktarma veya onay adımından önce kullanıcının kendi belirlediği kritik kontrol
 * sorularını hızlıca onaylatan koruyucu kontrol kapısı.
 */
export default function SignShieldModal({
  isOpen,
  onClose,
  onProceed,
  actionLabel = 'Raporu Dışa Aktar',
  decisionSummary,
  redLineHitCount = 0,
}) {
  const [customQuestions, setCustomQuestions] = useState(() => loadCustomGateQuestions());
  const [newQuestion, setNewQuestion] = useState('');
  const [checkedMap, setCheckedMap] = useState({});

  const allQuestions = [...DEFAULT_GATE_QUESTIONS, ...customQuestions];

  useEffect(() => {
    if (isOpen) setCheckedMap({});
  }, [isOpen]);

  if (!isOpen) return null;

  const checkedCount = allQuestions.filter((_, idx) => checkedMap[idx]).length;
  const allChecked = checkedCount === allQuestions.length && allQuestions.length > 0;

  const handleAddCustom = (e) => {
    e.preventDefault();
    const clean = newQuestion.trim();
    if (clean.length < 4) return;
    const next = [...customQuestions, clean];
    setCustomQuestions(next);
    try {
      localStorage.setItem(SHIELD_QUESTIONS_KEY, JSON.stringify(next));
    } catch {
      // Sessiz geç
    }
    setNewQuestion('');
  };

  const handleRemoveCustom = (customIdx) => {
    const next = customQuestions.filter((_, i) => i !== customIdx);
    setCustomQuestions(next);
    try {
      localStorage.setItem(SHIELD_QUESTIONS_KEY, JSON.stringify(next));
    } catch {
      // Sessiz geç
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-[2px]">
      <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="İmza Anı 60 Saniye Kalkanı"
        className="relative z-10 w-full max-w-lg rounded-2xl border shadow-2xl overflow-hidden animate-slide-down"
        style={{
          backgroundColor: 'var(--sk-surface)',
          borderColor: 'var(--sk-border)',
          color: 'var(--sk-text)',
        }}
      >
        {/* Başlık */}
        <div
          className="px-5 py-4 border-b flex items-center justify-between gap-3"
          style={{ backgroundColor: 'var(--sk-surface-2)', borderColor: 'var(--sk-border)' }}
        >
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5" style={{ color: 'var(--sk-green)' }} />
            <div>
              <h2 className="text-sm font-semibold" style={{ color: 'var(--sk-text-strong)' }}>
                İmza Anı &ldquo;60 Saniye Kalkanı&rdquo;
              </h2>
              <p className="text-xs" style={{ color: 'var(--sk-muted)' }}>
                Son adıma geçmeden önce kritik kontrolleri onaylayın.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="p-1.5 rounded-lg sk-btn-ghost cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[70vh] overflow-y-auto">
          {/* Kırmızı Çizgi / Reddedilen Madde Uyarısı */}
          {(redLineHitCount > 0 || (decisionSummary?.rejectCount || 0) > 0) && (
            <div
              className="p-3 rounded-xl border flex items-start gap-2.5 text-xs"
              style={{
                backgroundColor: 'var(--sk-red-bg)',
                borderColor: 'var(--sk-red-border)',
                color: 'var(--sk-red)',
              }}
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <div className="font-semibold">Dikkat: Çözülmemiş Kritik Maddeler Var</div>
                <p style={{ color: 'var(--sk-text)' }}>
                  {redLineHitCount > 0 && `${redLineHitCount} kırmızı çizgi ihlali `}
                  {decisionSummary?.rejectCount > 0 &&
                    `ve ${decisionSummary.rejectCount} "Reddedilecek" işaretli madde `}
                  bulunuyor. Karşı tarafla düzeltmeden imzalamayın.
                </p>
              </div>
            </div>
          )}

          {/* Onay Soruları */}
          <div className="space-y-2">
            {allQuestions.map((q, idx) => {
              const isCustom = idx >= DEFAULT_GATE_QUESTIONS.length;
              const customIdx = idx - DEFAULT_GATE_QUESTIONS.length;
              const checked = Boolean(checkedMap[idx]);
              return (
                <div
                  key={`${idx}-${q}`}
                  className="p-3 rounded-xl border flex items-start justify-between gap-2.5 transition-colors"
                  style={{
                    backgroundColor: checked ? 'var(--sk-green-bg)' : 'var(--sk-bg)',
                    borderColor: checked ? 'var(--sk-green-border)' : 'var(--sk-border)',
                  }}
                >
                  <label className="flex items-start gap-2.5 flex-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setCheckedMap((prev) => ({ ...prev, [idx]: !prev[idx] }))
                      }
                      className="mt-0.5 cursor-pointer"
                    />
                    <span className="text-xs leading-relaxed" style={{ color: 'var(--sk-text-strong)' }}>
                      {q}
                    </span>
                  </label>

                  {isCustom && (
                    <button
                      type="button"
                      onClick={() => handleRemoveCustom(customIdx)}
                      title="Özel soruyu sil"
                      className="p-1 sk-btn-ghost cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {/* Kendi Kontrol Sorunu Ekle */}
          <form onSubmit={handleAddCustom} className="flex items-center gap-2">
            <input
              type="text"
              value={newQuestion}
              onChange={(e) => setNewQuestion(e.target.value)}
              placeholder="Kendi kritik kontrol sorunuzu ekleyin..."
              className="flex-1 px-3 py-2 rounded-lg border text-xs focus:outline-none"
              style={{
                backgroundColor: 'var(--sk-bg)',
                borderColor: 'var(--sk-border)',
                color: 'var(--sk-text-strong)',
              }}
            />
            <button
              type="submit"
              disabled={newQuestion.trim().length < 4}
              className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium sk-btn-ghost cursor-pointer disabled:opacity-40"
            >
              <Plus className="w-3.5 h-3.5" />
              Ekle
            </button>
          </form>
        </div>

        {/* Alt Aksiyon */}
        <div
          className="px-5 py-3.5 border-t flex items-center justify-between gap-3"
          style={{ backgroundColor: 'var(--sk-surface-2)', borderColor: 'var(--sk-border)' }}
        >
          <span className="text-xs font-mono-tabular" style={{ color: 'var(--sk-muted)' }}>
            {checkedCount} / {allQuestions.length} onaylandı
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 text-xs font-medium sk-btn-ghost cursor-pointer"
            >
              Vazgeç
            </button>
            <button
              type="button"
              disabled={!allChecked}
              onClick={() => {
                onProceed?.();
                onClose?.();
              }}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold sk-btn-primary cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              {actionLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
