// ============================================================
// CircuitSimChatPanel — 电路仿真专用聊天面板
// ============================================================

import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ChatMessage, ChatSuggestion } from '../../types';
import { useToast } from '../Toast';

interface CircuitSimChatPanelProps {
  chatApi: (message: string, history: ChatMessage[]) => Promise<{ reply: string; suggestions?: ChatSuggestion[] }>;
  onCollapse?: () => void;
}

export default function CircuitSimChatPanel({ chatApi, onCollapse }: CircuitSimChatPanelProps) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [suggestions, setSuggestions] = useState<ChatSuggestion[] | null>(null);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSend = async () => {
    if (!input.trim() || loading) return;
    await doSend(input.trim());
  };

  const handleSuggestionClick = async (text: string) => {
    if (loading) return;
    await doSend(text);
  };

  const doSend = async (userText: string) => {
    setInput('');
    setSuggestions(null);

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      text: userText,
      timestamp: new Date().toISOString(),
    };
    setMessages(prev => [...prev, userMsg]);
    setLoading(true);

    try {
      const result = await chatApi(userText, messages);
      const aiMsg: ChatMessage = {
        id: `ai-${Date.now()}`,
        role: 'ai',
        text: result.reply,
        timestamp: new Date().toISOString(),
      };
      setMessages(prev => [...prev, aiMsg]);
      if (result.suggestions?.length) {
        setSuggestions(result.suggestions);
      }
    } catch {
      const errMsg: ChatMessage = {
        id: `err-${Date.now()}`,
        role: 'ai',
        text: t('circuitsim.chat.errorMsg', '抱歉，发生了错误，请重试。'),
        timestamp: new Date().toISOString(),
      };
      setMessages(prev => [...prev, errMsg]);
      showToast(t('circuitsim.chat.sendFailed', '发送失败'), 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="chat-panel circuitsim-chat-panel">
      <div className="chat-header">
        <h3>{t('circuitsim.chat.title', '电路仿真助手')}</h3>
        <button className="chat-collapse-btn" title={t('circuitsim.chat.collapseTitle', '收起')} onClick={onCollapse}>
          ✕
        </button>
      </div>

      <div className="chat-messages">
        {messages.length === 0 && (
          <div className="chat-message ai">
            <div className="avatar">AI</div>
            <div className="bubble">
              <span>{t('circuitsim.chat.initialPrompt', '你好！我是电路仿真助手，可以帮你分析电路、解决问题。')}</span>
            </div>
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
        {loading && (
          <div className="chat-message ai">
            <div className="avatar">AI</div>
            <div className="bubble"><span>{t('common.thinking', '思考中...')}</span></div>
          </div>
        )}
      </div>

      {suggestions && suggestions.length > 0 && (
        <div className="chat-suggestions">
          {suggestions.map(s => (
            <button
              key={s.id}
              className="chat-suggestion-chip"
              disabled={loading}
              onClick={() => handleSuggestionClick(s.text)}
            >
              {s.text}
            </button>
          ))}
        </div>
      )}

      <div className="chat-input-area">
        <textarea
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={t('circuitsim.chat.placeholder', '输入你的电路问题...')}
          rows={1}
          disabled={loading}
        />
        <div className="chat-input-controls">
          <button className="chat-ask-btn" onClick={handleSend} disabled={!input.trim() || loading}>
            {t('circuitsim.chat.send', '发送')}
          </button>
        </div>
      </div>
    </div>
  );
}
