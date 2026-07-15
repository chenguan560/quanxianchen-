import { useState, useRef, useCallback, type KeyboardEvent } from 'react';

interface EditableTitleProps {
  value: string;
  onSave: (newValue: string) => void;
}

export default function EditableTitle({ value, onSave }: EditableTitleProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const inputRef = useRef<HTMLInputElement>(null);

  const startEditing = useCallback(() => {
    setDraft(value);
    setEditing(true);
    // Focus after render
    requestAnimationFrame(() => inputRef.current?.select());
  }, [value]);

  const save = useCallback(() => {
    const trimmed = draft.trim();
    if (trimmed && trimmed !== value) {
      onSave(trimmed);
    } else {
      setDraft(value);
    }
    setEditing(false);
  }, [draft, value, onSave]);

  const handleKeyDown = useCallback(
    (e: KeyboardEvent<HTMLInputElement>) => {
      if (e.key === 'Enter') {
        save();
      } else if (e.key === 'Escape') {
        setDraft(value);
        setEditing(false);
      }
    },
    [save, value],
  );

  if (editing) {
    return (
      <input
        ref={inputRef}
        className="editable-title-input"
        value={draft}
        onChange={e => setDraft(e.target.value)}
        onBlur={save}
        onKeyDown={handleKeyDown}
        autoFocus
      />
    );
  }

  return (
    <span
      className="editable-title-display"
      onClick={startEditing}
      title="点击编辑项目标题"
      role="button"
      tabIndex={0}
      onKeyDown={e => { if (e.key === 'Enter') startEditing(); }}
    >
      {value}
      <span className="editable-title-edit-icon">✎</span>
    </span>
  );
}
