import { useState, useRef, useCallback, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import type { ChatMessage, ChatSuggestion } from '../../types';
import { sendChatMessage, streamChatMessage, modifyProject } from '../../api';

interface ChatPanelProps {
  projectId: string;
  projectTitle: string;
  versionLabel?: string;
  versionCount?: number;
  onRefresh?: () => void;
  onCollapse?: () => void;
}

export default function ChatPanel({ projectId, projectTitle, versionLabel, versionCount, onRefresh, onCollapse }: ChatPanelProps) {
  const { t } = useTranslation();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [mode, setMode] = useState('轻量版');
  const [suggestions, setSuggestions] = useState<ChatSuggestion[]>([]);
  const [loading, setLoading] = useState(false);
  const [streaming, setStreaming] = useState(false); // 流式回复进行中（增量渲染，不再显示"思考中"）
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  /** Auto-resize textarea */
  const autoResize = useCallback(() => {
    const ta = textareaRef.current;
    if (!ta) return;
    ta.style.height = 'auto';
    ta.style.height = Math.min(ta.scrollHeight, 150) + 'px';
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading, streaming]);

  // 卸载时中断未完成的流式请求
  useEffect(() => () => abortRef.current?.abort(), []);

  const handleSend = async () => {
    if (!input.trim() || loading) return;
    const userText = input.trim();
    setInput('');

    // Reset textarea height
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }

    // 先把用户消息塞进去
    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      text: userText,
      timestamp: new Date().toISOString(),
    };
    const placeholder: ChatMessage = {
      id: `ai-stream-${Date.now()}`,
      role: 'ai',
      text: '',
      timestamp: new Date().toISOString(),
    };
    setMessages(prev => [...prev, userMsg, placeholder]);
    setLoading(true);
    setStreaming(true);

    const abort = new AbortController();
    abortRef.current = abort;

    let reply = '';
    let gotEvent = false;

    try {

      await streamChatMessage(projectId, userText, messages, evt => {
        gotEvent = true;
        if (typeof evt.delta === 'string') {
          reply += evt.delta;
          // 增量更新占位气泡（不再显示"思考中"）
          setMessages(prev =>
            prev.map(m => (m.id === placeholder.id ? { ...m, text: reply } : m))
          );
        }
        if (evt.suggestions && Array.isArray(evt.suggestions)) {
          setSuggestions(evt.suggestions as ChatSuggestion[]);
        }
      }, abort.signal);

      if (reply.trim()) {
        setMessages(prev =>
          prev.map(m => (m.id === placeholder.id ? { ...m, text: reply } : m))
        );
      } else if (!gotEvent) {
        // 流未产出任何内容 → 显示兜底错误
        setMessages(prev =>
          prev.map(m =>
            m.id === placeholder.id
              ? { ...m, text: t('industrial.chat.errorMsg') }
              : m
          )
        );
      }
    } catch (err: unknown) {
      // 用户主动中止（取消请求）→ 保留已生成的部分
      if (abort.signal.aborted) {
        setMessages(prev =>
          prev.map(m => (m.id === placeholder.id ? { ...m, text: reply } : m))
        );
      } else {
        setMessages(prev =>
          prev.map(m =>
            m.id === placeholder.id
              ? { ...m, text: t('industrial.chat.errorMsg') }
              : m
          )
        );
      }
    } finally {
      setLoading(false);
      setStreaming(false);
      abortRef.current = null;
    }
  };

  const handleAccept = async (suggestion: ChatSuggestion) => {
    try {
      const result = await modifyProject(projectId, suggestion.text, mode);
      setMessages(prev => [
        ...prev,
        {
          id: `accept-${Date.now()}`,
          role: 'ai',
          text: `${t('industrial.chat.accepted', { text: suggestion.text })}`,
          timestamp: new Date().toISOString(),
        },
      ]);
      setSuggestions(prev => prev.filter(item => item.id !== suggestion.id));

      if (result.suggestions) {
        const newSugs = result.suggestions;
        setSuggestions(prev => [...prev, ...newSugs]);
      }

      onRefresh?.();
    } catch {
      setMessages(prev => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'ai',
          text: `${t('industrial.chat.acceptFailed', { text: suggestion.text })}`,
          timestamp: new Date().toISOString(),
        },
      ]);
    }
  };

  const handleIgnore = (suggestionId: string) => {
    setSuggestions(prev => prev.filter(item => item.id !== suggestionId));
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="chat-panel">
      <div className="chat-header">
        <h3>{t('industrial.chat.title')}</h3>
        <p>{projectTitle}</p>
        {versionLabel && (
          <span className="chat-version-badge">{versionLabel}{versionCount && versionCount > 0 ? ` (${versionCount})` : ''}</span>
        )}
        <button className="chat-collapse-btn" title={t('industrial.chat.collapseTitle')} onClick={onCollapse}>✕</button>
      </div>

      <div className="chat-messages">
        {messages.length === 0 && (
          <div className="chat-message ai">
            <div className="avatar">AI</div>
            <div className="bubble"><span>{t('industrial.chat.initialPrompt')}</span></div>
          </div>
        )}
        {messages.map(msg => (
          <div key={msg.id} className={`chat-message ${msg.role}`}>
            <div className="avatar">
              {msg.role === 'ai' ? 'AI' : 'U'}
            </div>
            <div className="bubble">
              <span>{msg.text}</span>
              <span className="timestamp">
                {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </span>
            </div>
          </div>
        ))}
        {loading && !streaming && (
          <div className="chat-message ai">
            <div className="avatar">AI</div>
            <div className="bubble"><span>{t('industrial.chat.thinking')}</span></div>
          </div>
        )}
      </div>

      {suggestions.length > 0 && (
        <div className="chat-suggestions">
          <div className="chat-suggestions-title">{t('industrial.chat.suggestionsTitle')}</div>
          {suggestions.map(suggestion => (
            <div key={suggestion.id} className="chat-suggestion-card">
              <div className="chat-suggestion-text">{suggestion.text}</div>
              <div className="chat-suggestion-actions">
                <button className="chat-suggestion-btn accept" onClick={() => handleAccept(suggestion)}>
                  {t('industrial.chat.accept')}
                </button>
                <button className="chat-suggestion-btn ignore" onClick={() => handleIgnore(suggestion.id)}>
                  {t('industrial.chat.ignore')}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="chat-input-area">
        <textarea
          ref={textareaRef}
          value={input}
          onChange={e => {
            setInput(e.target.value);
            // Defer auto-resize to next tick after state flush
            requestAnimationFrame(autoResize);
          }}
          onKeyDown={handleKeyDown}
          placeholder={t('industrial.chat.placeholder')}
          rows={1}
          disabled={loading}
        />
        <div className="chat-input-controls">
          <button className="chat-ask-btn" onClick={handleSend} disabled={!input.trim() || loading}>
            {loading ? t('industrial.chat.sending', '...') : t('industrial.chat.send')}
          </button>
          <select
            value={mode}
            onChange={e => setMode(e.target.value)}
            className="chat-mode-select"
          >
            <option value="轻量版">{t('industrial.chat.modeLight')}</option>
            <option value="标准版">{t('industrial.chat.modeStandard')}</option>
            <option value="专业版">{t('industrial.chat.modePro')}</option>
          </select>
        </div>
      </div>
      <div ref={messagesEndRef} />
    </div>
  );
}
