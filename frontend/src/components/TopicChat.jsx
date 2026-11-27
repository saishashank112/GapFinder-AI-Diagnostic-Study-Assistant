import React, { useEffect, useRef, useState } from 'react';
import { BookOpen, Layers, Send, ShieldCheck, X } from 'lucide-react';
import { api } from '../api';
import {
  GlassButton,
  GlassChatBubble,
  GlassInput,
  GlassPanel,
  GlassProgressBar,
  TriageStatusDot,
} from './glass';

export default function TopicChat({
  isOpen,
  onClose,
  topics = [],
  initialTopic = null,
}) {
  const [selectedTopicTitle, setSelectedTopicTitle] = useState('');
  const [selectedTopicId, setSelectedTopicId] = useState(null);
  const [question, setQuestion] = useState('');
  const [messages, setMessages] = useState([
    {
      id: 'welcome',
      role: 'assistant',
      covered: true,
      text: 'Ask me to explain any concept from your uploaded PDFs or notes. Every response is generated strictly from Stage A retrieved excerpts with verifiable page citations.',
      citations: [],
      sources: [],
      engine: 'strict_rag',
    },
  ]);
  const [loading, setLoading] = useState(false);
  const [expandedTraceId, setExpandedTraceId] = useState(null);
  const formRef = useRef(null);
  const endRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    if (initialTopic) {
      const title = initialTopic.title || initialTopic.topic_title || '';
      setSelectedTopicTitle(title);
      setSelectedTopicId(initialTopic.id || initialTopic.topic_id || null);
      if (isOpen && title) {
        setQuestion(
          `Explain "${title}" clearly using my uploaded study material, highlighting key definitions and common mistakes.`
        );
      }
    }
  }, [initialTopic, isOpen]);

  useEffect(() => {
    if (isOpen) {
      inputRef.current?.focus();
    }
  }, [isOpen]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const trimmed = question.trim();
    if (!trimmed || loading) return;

    const userMsg = {
      id: `u_${Date.now()}`,
      role: 'user',
      text: trimmed,
      topic: selectedTopicTitle || 'All Uploaded Materials',
    };
    setMessages((prev) => [...prev, userMsg]);
    setQuestion('');
    setLoading(true);

    try {
      const res = await api.explainTopic({
        topicId: selectedTopicId,
        topicTitle: selectedTopicTitle || null,
        question: trimmed,
      });
      setMessages((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          role: 'assistant',
          covered: res.covered_in_material,
          text: res.answer,
          citations: res.citations || [],
          sources: res.sources || [],
          engine: res.engine_used,
          trace: res.retrieval_trace,
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err_${Date.now()}`,
          role: 'assistant',
          covered: false,
          text: err.message || 'Unable to retrieve answer right now.',
          citations: [],
          sources: [],
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  // IME-safe Enter submit checking isComposing and Safari keyCode 229
  const handleTextareaKeyDown = (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      if (event.nativeEvent.isComposing || event.keyCode === 229) {
        return;
      }
      formRef.current?.requestSubmit();
    }
  };

  if (!isOpen) return null;

  return (
    <GlassPanel
      as="aside"
      aria-label="Explain this topic grounded AI copilot"
      className="flex flex-col h-full lg:h-[calc(100dvh-7.5rem)] lg:sticky lg:top-24 overflow-hidden animate-view-enter"
    >
      {/* Copilot Header */}
      <div className="p-4 border-b border-[var(--glass-border)] flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="size-8 rounded-lg grid place-items-center shrink-0 border border-[var(--glass-border-strong)] bg-[var(--glass-subtle)]">
            <BookOpen className="size-4 text-[var(--accent-blue)]" strokeWidth={1.5} aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h2 className="font-medium text-sm text-[var(--text-primary)]">
              Explain This Topic
            </h2>
            <p className="text-xs text-[var(--text-secondary)] flex items-center gap-1.5 mt-0.5">
              <TriageStatusDot status="strong" />
              <span className="truncate">Grounded strictly in uploaded files</span>
            </p>
          </div>
        </div>
        <GlassButton
          variant="secondary"
          onClick={onClose}
          aria-label="Close Explain This Topic sidebar"
          className="!min-block-size-8 !min-inline-size-8 !p-1.5"
        >
          <X className="size-4" strokeWidth={1.5} aria-hidden="true" />
        </GlassButton>
      </div>

      {/* Topic Focus Filter */}
      <div className="px-4 py-3 border-b border-[var(--glass-border)] bg-[var(--glass-subtle)] space-y-2">
        <label
          htmlFor="chat-topic-select"
          className="block text-xs font-medium text-[var(--text-muted)]"
        >
          Topic focus
        </label>
        <GlassInput
          as="select"
          id="chat-topic-select"
          value={selectedTopicTitle}
          onChange={(e) => {
            const val = e.target.value;
            setSelectedTopicTitle(val);
            const match = topics.find((t) => (t.title || t.topic_title) === val);
            setSelectedTopicId(match ? match.id || match.topic_id : null);
          }}
          className="!min-block-size-9 !py-1.5 !text-xs"
        >
          <option value="">All uploaded study materials</option>
          {topics.map((t) => {
            const title = t.title || t.topic_title;
            return (
              <option key={t.id || t.topic_id} value={title}>
                {title}
              </option>
            );
          })}
        </GlassInput>

        {topics.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-0.5">
            {topics.slice(0, 3).map((t) => {
              const title = t.title || t.topic_title;
              return (
                <button
                  key={t.id || t.topic_id}
                  type="button"
                  onClick={() => {
                    setSelectedTopicTitle(title);
                    setSelectedTopicId(t.id || t.topic_id);
                    setQuestion(`Summarize the key ideas of "${title}" with source citations.`);
                    inputRef.current?.focus();
                  }}
                  className="text-[11px] rounded-md border border-[var(--glass-border)] bg-[var(--glass-subtle)] hover:bg-[var(--glass-base)] px-2 py-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] truncate max-w-full cursor-pointer transition-colors"
                >
                  {title}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Conversation Stream */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {messages.map((msg) => (
          <GlassChatBubble
            key={msg.id}
            message={msg}
            isTraceExpanded={expandedTraceId === msg.id}
            onToggleTrace={() =>
              setExpandedTraceId(expandedTraceId === msg.id ? null : msg.id)
            }
          />
        ))}

        {loading && (
          <div className="glass-subtle p-3.5 space-y-2">
            <p className="text-xs font-medium text-[var(--text-secondary)] flex items-center gap-2">
              <Layers className="size-4 text-[var(--accent-blue)]" strokeWidth={1.5} aria-hidden="true" />
              <span>Searching Stage A excerpts and synthesizing answer</span>
            </p>
            <GlassProgressBar label="Generating grounded explanation" />
          </div>
        )}
        <div ref={endRef} />
      </div>

      {/* Copilot Input Composer */}
      <form
        ref={formRef}
        onSubmit={handleSubmit}
        className="p-4 border-t border-[var(--glass-border)] bg-[var(--glass-subtle)] space-y-2"
      >
        <label htmlFor="topic-chat-input" className="visually-hidden">
          Ask a question about your uploaded materials
        </label>
        <div className="flex gap-2 items-end">
          <textarea
            ref={inputRef}
            id="topic-chat-input"
            rows={2}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={handleTextareaKeyDown}
            placeholder="Ask about a topic or concept"
            className="glass-input !min-block-size-[44px] !py-2 !text-sm flex-1 resize-y"
          />
          <GlassButton
            type="submit"
            variant="primary"
            disabled={loading || !question.trim()}
            aria-label="Send grounded question"
            className="!min-block-size-[44px] !px-3.5"
          >
            <Send className="size-4" strokeWidth={1.5} aria-hidden="true" />
          </GlassButton>
        </div>
        <p className="text-xs text-[var(--text-muted)]">
          Enter to send · Shift+Enter for new line
        </p>
      </form>
    </GlassPanel>
  );
}
