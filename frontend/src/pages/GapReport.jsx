import React, { useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  FileCheck2,
  Flame,
  Gauge,
  MessageSquareText,
  RotateCw,
  Stethoscope,
} from 'lucide-react';
import {
  GlassButton,
  GlassCard,
  GlassEmptyState,
  GlassProgressRing,
  GlassTooltip,
  TriageStatusDot,
} from '../components/glass';

const STATUS_META = {
  Weak: {
    icon: AlertTriangle,
    accent: 'weak',
    color: 'var(--accent-rose)',
    border: 'var(--weak-border)',
    label: 'Weak • Urgent Fix',
  },
  Medium: {
    icon: Gauge,
    accent: 'medium',
    color: 'var(--accent-amber)',
    border: 'var(--medium-border)',
    label: 'Medium • Partial Mastery',
  },
  Strong: {
    icon: CheckCircle2,
    accent: 'strong',
    color: 'var(--accent-emerald)',
    border: 'var(--strong-border)',
    label: 'Strong • Mastered',
  },
};

export default function GapReport({
  gapReport,
  onNavigate,
  onRetestTopic,
  onAskTopic,
}) {
  const [filterStatus, setFilterStatus] = useState('All');

  const topics = gapReport?.topics || [];
  const counts = gapReport?.summary_counts || { Weak: 0, Medium: 0, Strong: 0 };
  const readiness = gapReport?.overall_readiness_pct ?? 0;
  const maxFreq = Math.max(1, ...topics.map((t) => t.past_paper_frequency || 0));

  const filteredTopics =
    filterStatus === 'All'
      ? topics
      : topics.filter((t) => t.status === filterStatus);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-medium text-[var(--accent-blue)]">
            <Stethoscope className="size-4" strokeWidth={1.5} aria-hidden="true" />
            <span>Core diagnostic output</span>
          </div>
          <h1 className="text-[28px] sm:text-[32px] font-medium text-[var(--text-primary)] tracking-[-0.02em]">
            Knowledge Gap Diagnosis
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Topics classified into Weak, Medium, and Strong tiers weighted by past-paper exam frequency
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <GlassButton variant="secondary" onClick={() => onNavigate('quiz')}>
            <RotateCw className="size-4 text-[var(--accent-blue)]" strokeWidth={1.5} aria-hidden="true" />
            <span>Take new quiz</span>
          </GlassButton>
          <GlassButton variant="primary" onClick={() => onNavigate('revision-plan')}>
            <CalendarClock className="size-4" strokeWidth={1.5} aria-hidden="true" />
            <span>Build adaptive plan</span>
          </GlassButton>
        </div>
      </div>

      {/* Diagnostic Overview Strip */}
      <GlassCard elevated className="p-5 sm:p-6 grid gap-6 md:grid-cols-12 items-center">
        <div className="md:col-span-4 flex items-center gap-4">
          <GlassProgressRing
            value={readiness}
            label="Overall Exam Readiness"
            sublabel="Readiness"
            colorVar={
              readiness >= 80
                ? 'var(--accent-emerald)'
                : readiness >= 50
                ? 'var(--accent-amber)'
                : 'var(--accent-rose)'
            }
            size={112}
            thickness={11}
          />
          <div>
            <h2 className="font-medium text-base text-[var(--text-primary)]">
              Exam readiness
            </h2>
            <p className="text-xs font-mono-meta text-[var(--text-secondary)] mt-1">
              {gapReport?.total_completed_attempts || 0} completed attempt(s) · {topics.length} topic(s)
            </p>
          </div>
        </div>

        {/* 3 Clinical Triage Category Filters */}
        <div className="md:col-span-8 grid grid-cols-1 sm:grid-cols-3 gap-3">
          {[
            {
              key: 'Weak',
              title: 'Weak (<50%)',
              sub: 'Urgent review',
              accent: 'weak',
              color: 'var(--accent-rose)',
              border: 'var(--weak-border)',
            },
            {
              key: 'Medium',
              title: 'Medium (50–79%)',
              sub: 'Partial mastery',
              accent: 'medium',
              color: 'var(--accent-amber)',
              border: 'var(--medium-border)',
            },
            {
              key: 'Strong',
              title: 'Strong (≥80%)',
              sub: 'Mastered',
              accent: 'strong',
              color: 'var(--accent-emerald)',
              border: 'var(--strong-border)',
            },
          ].map((cat) => {
            const active = filterStatus === cat.key;
            return (
              <GlassCard
                key={cat.key}
                as="button"
                type="button"
                interactive
                accent={active ? cat.accent : 'none'}
                onClick={() => setFilterStatus(active ? 'All' : cat.key)}
                className="p-4 text-left cursor-pointer"
                style={active ? { borderColor: cat.border } : undefined}
              >
                <div className="flex items-center gap-2 text-xs font-medium text-[var(--text-secondary)]">
                  <TriageStatusDot status={cat.key} />
                  <span>{cat.title}</span>
                </div>
                <p
                  className="text-2xl font-medium mt-2 font-mono-meta"
                  style={{ color: cat.color }}
                >
                  {counts[cat.key]}
                </p>
                <p className="text-xs text-[var(--text-muted)] mt-0.5">{cat.sub}</p>
              </GlassCard>
            );
          })}
        </div>
      </GlassCard>

      {/* Filter & Formula Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter topics by status">
          {['All', 'Weak', 'Medium', 'Strong'].map((statusKey) => {
            const active = filterStatus === statusKey;
            return (
              <button
                key={statusKey}
                type="button"
                aria-pressed={active}
                onClick={() => setFilterStatus(statusKey)}
                className={`glass-btn !min-block-size-9 !py-1.5 !px-3.5 !text-xs ${
                  active ? 'glass-btn-primary' : 'glass-btn-secondary'
                }`}
              >
                {statusKey}
              </button>
            );
          })}
        </div>
        <div className="flex items-center gap-1 text-xs text-[var(--text-muted)]">
          <span>Sorted by Urgency Score</span>
          <GlassTooltip
            label="Priority score formula"
            text="Priority = (1 - Accuracy) × (1 + 0.2 × PastPaperFrequency). Weak topics that show up frequently in past papers rank first."
          />
        </div>
      </div>

      {/* Topic Diagnosis Cards */}
      {topics.length === 0 ? (
        <GlassEmptyState
          icon={Stethoscope}
          title="No knowledge gaps diagnosed yet"
          description="Upload your study PDFs, extract topics, and complete a diagnostic quiz to generate a topic-by-topic gap diagnosis."
          actionLabel="Upload Materials & Extract Topics"
          onAction={() => onNavigate('upload')}
        />
      ) : (
        <div className="space-y-4">
          {filteredTopics.map((item) => {
            const meta = STATUS_META[item.status] || STATUS_META.Weak;
            const StatusIcon = meta.icon;
            const weightPct = Math.round(((item.past_paper_frequency || 0) / maxFreq) * 100);

            return (
              <GlassCard
                as="article"
                key={item.topic_id}
                interactive
                className="p-5 sm:p-6 space-y-4"
              >
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-5">
                  <div className="space-y-3 flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className="inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium"
                        style={{
                          background: `var(--${meta.accent}-bg)`,
                          borderColor: meta.border,
                          color: meta.color,
                        }}
                      >
                        <TriageStatusDot status={item.status} />
                        <span>{meta.label}</span>
                      </span>

                      <span className="inline-flex items-center gap-1.5 rounded-md border border-[var(--glass-border)] bg-[var(--glass-subtle)] px-2.5 py-1 text-xs font-mono-meta text-[var(--text-secondary)]">
                        <Flame className="size-3.5 text-[var(--text-muted)]" strokeWidth={1.5} aria-hidden="true" />
                        <span>{item.past_paper_frequency} past exam Qs</span>
                      </span>

                      <span className="text-xs font-mono-meta text-[var(--text-muted)]">
                        Priority <strong className="font-medium text-[var(--text-primary)]">{item.priority_score}</strong>
                      </span>
                    </div>

                    <h2 className="text-lg font-medium text-[var(--text-primary)]">
                      {item.topic_title}
                    </h2>

                    {/* Weightage Visual Indicator */}
                    {item.past_paper_frequency > 0 && (
                      <div className="flex items-center gap-3 text-xs text-[var(--text-muted)] max-w-xs">
                        <span className="shrink-0">Exam weight</span>
                        <div className="flex-1 h-1.5 rounded-full bg-[rgba(255,255,255,0.06)] overflow-hidden">
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${Math.max(12, weightPct)}%`,
                              backgroundColor: 'var(--accent-blue)',
                            }}
                          />
                        </div>
                      </div>
                    )}

                    {/* Medical Diagnosis Reason */}
                    <div className="glass-subtle p-4 text-sm">
                      <span className="font-medium text-[var(--text-primary)]">Diagnosis: </span>
                      <span className="text-[var(--text-secondary)] prose-measure">
                        {item.reason}
                      </span>
                    </div>

                    {item.citations?.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {item.citations.map((cite) => (
                          <span
                            key={cite}
                            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--glass-border)] bg-[var(--glass-subtle)] px-2.5 py-1 text-xs font-mono-meta text-[var(--text-secondary)]"
                          >
                            <TriageStatusDot status="strong" />
                            <FileCheck2
                              className="size-3.5 text-[var(--text-muted)]"
                              strokeWidth={1.5}
                              aria-hidden="true"
                            />
                            <span>{cite}</span>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Accuracy Ring & Actions */}
                  <div className="flex sm:flex-row md:flex-col items-center md:items-end justify-between gap-4 shrink-0">
                    <div className="flex items-center gap-3.5">
                      <div className="text-right">
                        <p className="text-xl font-medium leading-none font-mono-meta text-[var(--text-primary)]">
                          {item.attempted ? `${item.accuracy_pct}%` : 'Untested'}
                        </p>
                        <p className="text-xs font-mono-meta text-[var(--text-muted)] mt-1">
                          {item.attempted
                            ? `${item.correct}/${item.total} correct`
                            : '0 attempts yet'}
                        </p>
                      </div>
                      <GlassProgressRing
                        value={item.attempted ? item.accuracy_pct : 0}
                        label={`${item.topic_title} mastery`}
                        colorVar={meta.color}
                        size={68}
                        thickness={7}
                      />
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <GlassButton
                        variant="secondary"
                        onClick={() => onAskTopic(item)}
                        className="!min-block-size-8 !py-1.5 !px-3 !text-xs"
                      >
                        <MessageSquareText
                          className="size-4 text-[var(--accent-blue)]"
                          strokeWidth={1.5}
                          aria-hidden="true"
                        />
                        <span>Explain topic</span>
                      </GlassButton>
                      <GlassButton
                        variant="primary"
                        onClick={() => onRetestTopic(item.topic_id)}
                        className="!min-block-size-8 !py-1.5 !px-3 !text-xs"
                      >
                        <RotateCw className="size-3.5" aria-hidden="true" />
                        <span>Retest Topic</span>
                      </GlassButton>
                    </div>
                  </div>
                </div>
              </GlassCard>
            );
          })}
        </div>
      )}
    </div>
  );
}
