import { useState } from 'react';
import {
  MessageSquareQuote,
  Copy,
  Check,
  Mail,
  MessageCircle,
  FileWarning,
  ChevronDown,
} from 'lucide-react';
import { formatMessagePack } from '../engine/analyzer';

const TONE_ICON = {
  polite: MessageCircle,
  formal: Mail,
  notice: FileWarning,
};

/**
 * Karşı Tarafa Sorulacak Sorular + 3 Tonlu "Karşı Tarafa Mesaj Paketi"
 * 1) Nazik Soru (WhatsApp / SMS)
 * 2) Resmi Revize Talebi (E-posta)
 * 3) İhtar / Noter Öncesi Özet
 */
export default function QuestionsSection({ questions, result }) {
  const [copiedIndex, setCopiedIndex] = useState(null);
  const [copiedTone, setCopiedTone] = useState(null);
  const [openToneId, setOpenToneId] = useState('formal');

  if (!questions || questions.length === 0) return null;

  const messagePack = formatMessagePack(result);

  const handleCopyQuestion = async (text, idx) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIndex(idx);
      setTimeout(() => {
        setCopiedIndex((curr) => (curr === idx ? null : curr));
      }, 1800);
    } catch {
      // Sessiz geç
    }
  };

  const handleCopyTone = async (tone) => {
    try {
      await navigator.clipboard.writeText(tone.text);
      setCopiedTone(tone.id);
      setTimeout(() => {
        setCopiedTone((curr) => (curr === tone.id ? null : curr));
      }, 1900);
    } catch {
      // Sessiz geç
    }
  };

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h2
          className="text-[11px] font-semibold uppercase tracking-wider"
          style={{ color: 'var(--sk-muted)' }}
        >
          Karşı Tarafa Sorulacak Sorular
        </h2>
        <span className="text-[11px] truncate" style={{ color: 'var(--sk-dim)' }}>
          İmza öncesi teyit için hazır
        </span>
      </div>

      <div className="space-y-2.5">
        {questions.map((question, idx) => {
          const isCopied = copiedIndex === idx;
          return (
            <div
              key={idx}
              className="rounded-xl p-4 flex items-start justify-between gap-3"
              style={{ backgroundColor: 'var(--sk-surface)' }}
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <MessageSquareQuote
                  className="w-4 h-4 shrink-0 mt-0.5"
                  style={{ color: 'var(--sk-green)' }}
                />
                <p className="text-sm leading-relaxed" style={{ color: 'var(--sk-text)' }}>
                  {question}
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleCopyQuestion(question, idx)}
                title="Soruyu kopyala"
                className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium sk-btn-ghost cursor-pointer"
                style={
                  isCopied
                    ? { backgroundColor: 'var(--sk-green-bg)', color: 'var(--sk-green)' }
                    : undefined
                }
              >
                {isCopied ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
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

      {/* 3 Tonlu Karşı Tarafa Mesaj Paketi */}
      {messagePack.length > 0 && (
        <div
          className="rounded-xl p-4 space-y-3"
          style={{ backgroundColor: 'var(--sk-surface)' }}
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-semibold" style={{ color: 'var(--sk-text-strong)' }}>
                Karşı Tarafa Mesaj Paketi (3 Hazır Ton)
              </h3>
              <p className="text-[11px]" style={{ color: 'var(--sk-muted)' }}>
                İstediğiniz tonu tek tıkla kopyalayın veya önizleyin
              </p>
            </div>
          </div>

          <div className="space-y-2">
            {messagePack.map((tone) => {
              const Icon = TONE_ICON[tone.id] || Mail;
              const isOpen = openToneId === tone.id;
              const isCopied = copiedTone === tone.id;

              return (
                <div
                  key={tone.id}
                  className="rounded-lg overflow-hidden"
                  style={{ backgroundColor: 'var(--sk-surface-2)' }}
                >
                  <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setOpenToneId(isOpen ? null : tone.id)}
                      className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <Icon
                        className="w-4 h-4 shrink-0"
                        style={{
                          color:
                            tone.id === 'polite'
                              ? 'var(--sk-green)'
                              : tone.id === 'notice'
                              ? 'var(--sk-amber)'
                              : 'var(--sk-accent-soft)',
                        }}
                      />
                      <span
                        className="text-xs font-semibold truncate"
                        style={{ color: 'var(--sk-text-strong)' }}
                      >
                        {tone.title}
                      </span>
                      <span
                        className="text-[10px] px-1.5 py-0.5 rounded shrink-0"
                        style={{ backgroundColor: 'var(--sk-bg)', color: 'var(--sk-muted)' }}
                      >
                        {tone.channel}
                      </span>
                      <ChevronDown
                        className={`w-3.5 h-3.5 ml-auto shrink-0 transition-transform ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                        style={{ color: 'var(--sk-dim)' }}
                      />
                    </button>

                    <button
                      type="button"
                      onClick={() => handleCopyTone(tone)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium sk-btn-ghost cursor-pointer shrink-0"
                      style={
                        isCopied
                          ? { backgroundColor: 'var(--sk-green-bg)', color: 'var(--sk-green)' }
                          : undefined
                      }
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

                  {isOpen && (
                    <pre
                      className="px-3.5 pb-3.5 pt-2 border-t text-xs whitespace-pre-wrap font-sans leading-relaxed animate-slide-down"
                      style={{
                        borderColor: 'var(--sk-border)',
                        color: 'var(--sk-text)',
                      }}
                    >
                      {tone.text}
                    </pre>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
