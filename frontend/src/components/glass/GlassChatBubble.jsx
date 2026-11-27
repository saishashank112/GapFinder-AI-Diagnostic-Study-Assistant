import React from 'react';
import { FileCheck2, Layers, ShieldAlert } from 'lucide-react';
import { TriageStatusDot } from './GlassPrimitives';

export function GlassChatBubble({
  message,
  isTraceExpanded,
  onToggleTrace,
}) {
  const isUser = message.role === 'user';
  const isGuardrail = !isUser && message.covered === false;

  return (
    <div
      className={`flex flex-col gap-2 animate-view-enter ${
        isUser ? 'items-end' : 'items-start'
      }`}
    >
      <div
        className="rounded-xl px-4 py-3 text-sm max-w-[94%] whitespace-pre-wrap border"
        style={
          isUser
            ? {
                background: 'var(--brand-bg)',
                borderColor: 'var(--brand-border)',
                color: 'var(--text-primary)',
              }
            : isGuardrail
            ? {
                background: 'var(--medium-bg)',
                borderColor: 'var(--medium-border)',
                color: 'var(--text-primary)',
              }
            : {
                background: 'var(--glass-base)',
                borderColor: 'var(--glass-border)',
                color: 'var(--text-primary)',
              }
        }
      >
        {isGuardrail && (
          <div className="flex items-center gap-2 text-xs font-medium text-[var(--accent-amber)] mb-1.5">
            <ShieldAlert className="size-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
            <span>Outside uploaded material</span>
          </div>
        )}
        <div className="prose-measure leading-relaxed">{message.text}</div>
      </div>

      {!isUser && message.citations?.length > 0 && (
        <div className="w-full space-y-2 pt-0.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {message.citations.map((cite) => (
              <span
                key={cite}
                className="inline-flex items-center gap-1.5 rounded-md border border-[var(--glass-border)] bg-[var(--glass-subtle)] px-2 py-1 text-xs font-mono-meta text-[var(--text-secondary)]"
              >
                <TriageStatusDot status="strong" />
                <FileCheck2 className="size-3.5 text-[var(--text-muted)]" strokeWidth={1.5} aria-hidden="true" />
                <span>{cite}</span>
              </span>
            ))}
            {message.sources?.length > 0 && (
              <button
                type="button"
                onClick={onToggleTrace}
                className="text-xs font-medium text-[var(--accent-blue)] hover:underline px-1.5 py-0.5 cursor-pointer"
              >
                {isTraceExpanded ? 'Hide Stage A excerpts' : 'Inspect Stage A sources'}
              </button>
            )}
          </div>

          {isTraceExpanded && (
            <div className="glass-subtle p-3 space-y-2 text-xs">
              <p className="font-medium text-[var(--text-secondary)] flex items-center gap-2">
                <Layers className="size-4 text-[var(--accent-blue)]" strokeWidth={1.5} aria-hidden="true" />
                <span className="font-mono-meta">
                  Stage A ({message.trace?.embedding_backend}) → Stage B ({message.engine})
                </span>
              </p>
              {message.sources.map((src, idx) => (
                <div
                  key={idx}
                  className="rounded-lg border border-[var(--glass-border)] bg-[rgba(255,255,255,0.025)] p-3 space-y-1"
                >
                  <div className="flex justify-between font-medium text-[var(--text-primary)]">
                    <span className="font-mono-meta text-xs">{src.citation}</span>
                    <span className="text-[var(--accent-blue)] font-mono-meta">
                      {Math.round(src.similarity * 100)}% match
                    </span>
                  </div>
                  <p className="text-[var(--text-secondary)] leading-relaxed">{src.excerpt}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
