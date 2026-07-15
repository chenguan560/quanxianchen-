import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';

interface PromptInputProps {
  onGenerate: (prompt: string) => Promise<void>;
  loading: boolean;
  value?: string;
  onValueChange?: (value: string) => void;
}

export default function PromptInput({ onGenerate, loading, value: externalValue, onValueChange }: PromptInputProps) {
  const { t } = useTranslation();
  const [internalPrompt, setInternalPrompt] = useState('');
  const prompt = externalValue !== undefined ? externalValue : internalPrompt;
  const setPrompt = onValueChange || setInternalPrompt;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!prompt.trim() || loading) return;
    await onGenerate(prompt.trim());
  };

  return (
    <section className="prompt-section">
      <form className="prompt-form" onSubmit={handleSubmit}>
        <textarea
          className="prompt-textarea"
          placeholder={t('prompt.placeholder')}
          value={prompt}
          onChange={e => setPrompt(e.target.value)}
          disabled={loading}
        />
        <div className="prompt-actions">
          <button
            type="submit"
            className="btn btn-primary"
            disabled={!prompt.trim() || loading}
          >
            {loading ? t('prompt.generating') : t('prompt.generate')}
          </button>
        </div>
      </form>
    </section>
  );
}
