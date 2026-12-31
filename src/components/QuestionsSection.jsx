import { useState } from 'react';
import { MessageSquareQuote, Copy, Check, Mail, MessageCircle, ChevronDown } from 'lucide-react';
import { formatRevisionEmail } from '../engine/analyzer';

export default function QuestionsSection({ questions, result }) {
  const [copiedIndex, setCopiedIndex] = useState(null);
  const [draftMode, setDraftMode] = useState('email');
  const [draftCopied, setDraftCopied] = useState(false);
  const [showPreview, setShowPreview] = useState(false);

  if (!questions || questions.length === 0) return null;

  const draftText = formatRevisionEmail(result, draftMode);

  const handleCopyQuestion = async (text, idx) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIndex(idx);
      setTimeout(() => {
        setCopiedIndex((curr) => (curr === idx ? null : curr));
      }, 1800);
    } catch {
      // Clipboard API engellenirse sessiz geç
    }
  };

  const handleCopyDraft = async () => {
    if (!draftText) return;
    try {
      await navigator.clipboard.writeText(draftText);
      setDraftCopied(true);
      setTimeout(() => setDraftCopied(false), 2000);
    } catch {
      // Clipboard API engellenirse sessiz geç
    }
  };

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[#7E8A9B]">
          3. Karşı Tarafa Sorulacak Sorular
        </h2>
        <span className="text-[11px] text-[#667285] truncate">
          İmza öncesi e-posta / mesaj için hazır
        </span>
      </div>

      <div className="space-y-2.5">
        {questions.map((question, idx) => {
          const isCopied = copiedIndex === idx;
          return (
            <div
              key={idx}
              className="p-4 rounded-xl bg-[#151B24] border border-[#232C3B] flex items-start justify-between gap-3 hover:border-[#2E3A4D] transition-colors"
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <MessageSquareQuote className="w-4 h-4 text-[#5FB38B] shrink-0 mt-0.5" />
                <p className="text-sm text-[#D6DCE5] leading-relaxed">{question}</p>
              </div>
              <button
                type="button"
                onClick={() => handleCopyQuestion(question, idx)}
                title="Soruyu kopyala"
                className={`shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                  isCopied
                    ? 'bg-[#5FB38B]/10 text-[#5FB38B] border-[#5FB38B]/25'
                    : 'bg-transparent hover:bg-[#1A2230] text-[#9AA4B2] hover:text-[#D6DCE5] border-[#232C3B]'
                }`}
              >
                {isCopied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#5FB38B]" />
                    Kopyalandı
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    Kopyala
                  </>
                )}
              </button>
            </div>
          );
        })}
      </div>

      {draftText && (
        <div className="rounded-xl bg-[#151B24] border border-[#232C3B] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2 min-w-0">
              {draftMode === 'whatsapp' ? (
                <MessageCircle className="w-4 h-4 text-[#5FB38B] shrink-0" />
              ) : (
                <Mail className="w-4 h-4 text-[#7AA2C9] shrink-0" />
              )}
              <div className="min-w-0">
                <div className="text-xs font-medium text-[#D6DCE5] truncate">
                  İtiraz / Revize E-postası Taslağı
                </div>
                <div className="text-[11px] text-[#7E8A9B] truncate">
                  Riskler, tutar/tarihler ve sorular otomatik eklendi
                </div>
              </div>
            </div>

            <div className="inline-flex rounded-lg bg-[#0E1117] p-0.5 border border-[#232C3B] shrink-0">
              <button
                type="button"
                onClick={() => setDraftMode('email')}
                className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                  draftMode === 'email'
                    ? 'bg-[#1D2533] text-[#D6DCE5]'
                    : 'text-[#7E8A9B] hover:text-[#C2CBD7]'
                }`}
              >
                E-posta
              </button>
              <button
                type="button"
                onClick={() => setDraftMode('whatsapp')}
                className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                  draftMode === 'whatsapp'
                    ? 'bg-[#1D2533] text-[#D6DCE5]'
                    : 'text-[#7E8A9B] hover:text-[#C2CBD7]'
                }`}
              >
                WhatsApp / Kısa Mesaj
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setShowPreview((prev) => !prev)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#9AA4B2] hover:text-[#D6DCE5] bg-transparent hover:bg-[#1A2230] border border-[#232C3B] transition-colors cursor-pointer"
            >
              {showPreview ? 'Taslağı Gizle' : 'Taslağı Önizle'}
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform duration-200 ${
                  showPreview ? 'rotate-180' : ''
                }`}
              />
            </button>

            <button
              type="button"
              onClick={handleCopyDraft}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                draftCopied
                  ? 'bg-[#5FB38B]/10 text-[#5FB38B] border-[#5FB38B]/25'
                  : 'bg-[#2B6CB0]/15 hover:bg-[#2B6CB0]/25 text-[#A7C5E8] border-[#2B6CB0]/35'
              }`}
            >
              {draftCopied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#5FB38B]" />
                  {draftMode === 'whatsapp' ? 'Mesaj Kopyalandı' : 'Taslak Kopyalandı'}
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  {draftMode === 'whatsapp'
                    ? 'WhatsApp Mesajını Kopyala'
                    : 'E-posta Taslağını Kopyala'}
                </>
              )}
            </button>
          </div>

          {showPreview && (
            <pre className="p-3.5 rounded-lg bg-[#0E1117] border border-[#232C3B] text-xs text-[#B8C2D0] whitespace-pre-wrap font-sans leading-relaxed animate-slide-down">
              {draftText}
            </pre>
          )}
        </div>
      )}
    </section>
  );
}
