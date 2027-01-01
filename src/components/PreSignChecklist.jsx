import { useEffect, useState } from 'react';
import {
  ClipboardCheck,
  CheckSquare,
  Square,
  StickyNote,
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
} from 'lucide-react';

/**
 * İmza Öncesi Kontrol Listesi:
 * - Madde bazlı kullanıcı karar etiketlerinden (Kabul / Pazarlık / Red) doğrudan etkilenir
 * - Her maddeye sunucusuz, localStorage tabanlı tarih damgalı yerel kanıt notu eklenebilir
 */
export default function PreSignChecklist({
  contractType,
  decisionSummary,
  notesMap = {},
  onSaveNote,
}) {
  const [checkedMap, setCheckedMap] = useState({});
  const [editingIdx, setEditingIdx] = useState(null);
  const [draftNote, setDraftNote] = useState('');

  useEffect(() => {
    setCheckedMap({});
    setEditingIdx(null);
    setDraftNote('');
  }, [contractType?.id]);

  if (!contractType || !contractType.checklist || contractType.checklist.length === 0) {
    return null;
  }

  const toggle = (idx) => {
    setCheckedMap((prev) => ({ ...prev, [idx]: !prev[idx] }));
  };

  const openNoteEditor = (idx) => {
    if (editingIdx === idx) {
      setEditingIdx(null);
      return;
    }
    setDraftNote(notesMap[idx]?.text || '');
    setEditingIdx(idx);
  };

  const handleSaveNote = (e, idx) => {
    e.preventDefault();
    onSaveNote?.(idx, draftNote);
    setEditingIdx(null);
  };

  const completedCount = Object.values(checkedMap).filter(Boolean).length;

  const statusTone =
    decisionSummary?.status === 'blocked'
      ? { color: 'var(--sk-red)', bg: 'var(--sk-red-bg)', icon: AlertOctagon }
      : decisionSummary?.status === 'negotiate'
      ? { color: 'var(--sk-amber)', bg: 'var(--sk-amber-bg)', icon: AlertTriangle }
      : decisionSummary?.status === 'ready'
      ? { color: 'var(--sk-green)', bg: 'var(--sk-green-bg)', icon: CheckCircle2 }
      : null;

  return (
    <section
      className="rounded-xl p-4 space-y-3"
      style={{ backgroundColor: 'var(--sk-surface)' }}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <ClipboardCheck className="w-4 h-4 shrink-0" style={{ color: 'var(--sk-green)' }} />
          <h3
            className="text-[11px] font-semibold uppercase tracking-wider truncate"
            style={{ color: 'var(--sk-muted)' }}
          >
            İmza Öncesi Kontrol Listesi — {contractType.label}
          </h3>
        </div>
        <span className="text-[11px] font-mono-tabular shrink-0" style={{ color: 'var(--sk-green)' }}>
          {completedCount}/{contractType.checklist.length}
        </span>
      </div>

      {/* Karar Etiketlerine Göre Canlı Hazırlık Durumu */}
      {decisionSummary && statusTone && (
        <div
          className="px-3 py-2 rounded-lg text-xs flex items-start gap-2 leading-relaxed"
          style={{ backgroundColor: statusTone.bg, color: statusTone.color }}
        >
          <statusTone.icon className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>{decisionSummary.message}</span>
        </div>
      )}

      <div className="space-y-2">
        {contractType.checklist.map((item, idx) => {
          const isChecked = Boolean(checkedMap[idx]);
          const savedNote = notesMap[idx];
          const isEditing = editingIdx === idx;

          return (
            <div
              key={idx}
              className="rounded-lg p-2.5 space-y-2 transition-colors"
              style={{
                backgroundColor: isChecked ? 'var(--sk-green-bg)' : 'var(--sk-surface-2)',
              }}
            >
              <div className="flex items-start justify-between gap-2">
                <button
                  type="button"
                  onClick={() => toggle(idx)}
                  className={`flex-1 text-left flex items-start gap-2.5 cursor-pointer ${
                    isChecked ? 'line-through' : ''
                  }`}
                  style={{ color: isChecked ? 'var(--sk-muted)' : 'var(--sk-text)' }}
                >
                  {isChecked ? (
                    <CheckSquare
                      className="w-4 h-4 shrink-0 mt-0.5"
                      style={{ color: 'var(--sk-green)' }}
                    />
                  ) : (
                    <Square
                      className="w-4 h-4 shrink-0 mt-0.5"
                      style={{ color: 'var(--sk-dim)' }}
                    />
                  )}
                  <span className="text-xs leading-relaxed">{item}</span>
                </button>

                <button
                  type="button"
                  onClick={() => openNoteEditor(idx)}
                  title="Yerel kanıt notu ekle / düzenle"
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] shrink-0 cursor-pointer"
                  style={{
                    color: savedNote ? 'var(--sk-accent-soft)' : 'var(--sk-dim)',
                  }}
                >
                  <StickyNote className="w-3 h-3" />
                  <span>{savedNote ? 'Notu Düzenle' : 'Not'}</span>
                </button>
              </div>

              {savedNote && !isEditing && (
                <div
                  className="ml-6 px-2.5 py-1.5 rounded text-[11px] flex items-center justify-between gap-2 flex-wrap"
                  style={{ backgroundColor: 'var(--sk-bg)', color: 'var(--sk-text)' }}
                >
                  <span>{savedNote.text}</span>
                  <span className="font-mono-tabular text-[10px]" style={{ color: 'var(--sk-dim)' }}>
                    {savedNote.savedAt}
                  </span>
                </div>
              )}

              {isEditing && (
                <form
                  onSubmit={(e) => handleSaveNote(e, idx)}
                  className="ml-6 flex items-center gap-1.5"
                >
                  <input
                    type="text"
                    value={draftNote}
                    onChange={(e) => setDraftNote(e.target.value)}
                    placeholder="Örn: Elektrik sayacı 14.520 kWh, tutanak imzalandı..."
                    className="flex-1 px-2.5 py-1.5 rounded-md border text-xs focus:outline-none"
                    style={{
                      backgroundColor: 'var(--sk-bg)',
                      borderColor: 'var(--sk-border)',
                      color: 'var(--sk-text-strong)',
                    }}
                  />
                  <button
                    type="submit"
                    className="px-2.5 py-1.5 text-[11px] font-medium sk-btn-primary cursor-pointer"
                  >
                    Kaydet
                  </button>
                </form>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
