import React, { useState } from 'react';
import {
  BookOpen,
  Check,
  CheckCircle2,
  ClipboardCheck,
  FileCheck2,
  FolderUp,
  Layers,
} from 'lucide-react';
import {
  GlassCard,
  GlassProgressBar,
  GlassProgressRing,
  TriageStatusDot,
} from '../../components/glass';

const JOURNEY_STEPS = [
  {
    step: '01',
    title: 'Upload your study files',
    desc: 'Add PDFs or text files for your syllabus, notes, textbooks, and past exam papers',
    icon: FolderUp,
  },
  {
    step: '02',
    title: 'Build your topic map',
    desc: 'GapFinder detects headings, maps subtopics, and scores past-paper exam weightage',
    icon: Layers,
  },
  {
    step: '03',
    title: 'Take diagnostic quizzes',
    desc: 'Answer grounded MCQ and short-answer questions tied directly to source pages',
    icon: ClipboardCheck,
  },
  {
    step: '04',
    title: 'Close knowledge gaps',
    desc: 'Follow your Weak, Medium, and Strong diagnosis and adaptive revision plan',
    icon: CheckCircle2,
  },
];

const SHOWCASE_TABS = [
  { id: 'topics', label: 'Topic extraction' },
  { id: 'quiz', label: 'Diagnostic quiz' },
  { id: 'gap', label: 'Gap report' },
  { id: 'plan', label: 'Adaptive plan' },
  { id: 'analytics', label: 'Analytics' },
  { id: 'explainer', label: 'Topic explainer' },
];

export function HowItWorksSection() {
  return (
    <section
      id="how-it-works"
      tabIndex={-1}
      className="reveal-section py-20 px-4 sm:px-6 mx-auto max-w-7xl space-y-10"
    >
      <div className="max-w-2xl space-y-2">
        <p className="text-sm text-[var(--accent-blue)]">Closed-loop workflow</p>
        <h2 className="text-3xl sm:text-4xl font-medium text-[var(--text-primary)] tracking-[-0.025em]">
          From unstructured notes to exam readiness in four steps
        </h2>
      </div>

      <div className="relative">
        <div
          aria-hidden="true"
          className="hidden lg:block absolute top-11 left-12 right-12 h-px bg-[var(--glass-border-strong)]"
        />

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4 relative">
          {JOURNEY_STEPS.map((item) => {
            const Icon = item.icon;
            return (
              <GlassCard key={item.step} interactive className="p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="size-10 rounded-lg grid place-items-center border border-[var(--glass-border-strong)] bg-[var(--bg-tertiary)]">
                    <Icon className="size-4 text-[var(--accent-blue)]" strokeWidth={1.5} aria-hidden="true" />
                  </div>
                  <span className="text-xs font-mono-meta px-2 py-1 rounded-md border border-[var(--glass-border)] bg-[var(--glass-subtle)] text-[var(--text-secondary)]">
                    Step {item.step}
                  </span>
                </div>
                <div className="space-y-1.5">
                  <h3 className="font-medium text-base text-[var(--text-primary)]">
                    {item.title}
                  </h3>
                  <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                    {item.desc}
                  </p>
                </div>
              </GlassCard>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export function ProductShowcaseSection() {
  const [activePreview, setActivePreview] = useState('gap');

  return (
    <section
      id="showcase"
      tabIndex={-1}
      className="reveal-section py-20 px-4 sm:px-6 mx-auto max-w-7xl space-y-10"
    >
      <div className="max-w-2xl space-y-2">
        <p className="text-sm text-[var(--accent-blue)]">Product preview</p>
        <h2 className="text-3xl sm:text-4xl font-medium text-[var(--text-primary)] tracking-[-0.025em]">
          Designed for focused revision and measurable progress
        </h2>
      </div>

      {/* Preview Switcher */}
      <div
        role="group"
        aria-label="Product showcase views"
        className="flex flex-wrap gap-2"
      >
        {SHOWCASE_TABS.map((tab) => {
          const active = activePreview === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              aria-pressed={active}
              onClick={() => setActivePreview(tab.id)}
              className={`glass-btn !min-block-size-9 !py-1.5 !px-3.5 !text-[13px] ${
                active ? 'glass-btn-primary' : 'glass-btn-secondary'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Frosted Smoked-Graphite Showcase Window */}
      <GlassCard elevated className="p-5 sm:p-8 max-w-5xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--glass-border)] pb-4">
          <div className="flex items-center gap-2.5">
            <TriageStatusDot status="brand" />
            <span className="text-xs font-mono-meta text-[var(--text-secondary)]">
              GapFinder workspace — {SHOWCASE_TABS.find((t) => t.id === activePreview)?.label}
            </span>
          </div>
          <span className="text-xs font-mono-meta text-[var(--text-muted)]">
            Stage A retrieval → Stage B synthesis
          </span>
        </div>

        {activePreview === 'topics' && (
          <div className="grid gap-4 md:grid-cols-2 animate-view-enter">
            {[
              {
                title: '1. Chain of Thought Reasoning',
                weight: '4 past Qs · High',
                status: 'weak',
                subs: ['Step-by-step decomposition', 'Intermediate verification', 'Zero-shot CoT'],
              },
              {
                title: '2. Prompt Chaining Workflows',
                weight: '2 past Qs · Medium',
                status: 'medium',
                subs: ['Sequential handoff', 'Schema validation', 'Error isolation'],
              },
            ].map((t) => (
              <div key={t.title} className="glass-subtle p-4 space-y-3">
                <div className="flex justify-between gap-2 items-start">
                  <h3 className="font-medium text-sm text-[var(--text-primary)]">{t.title}</h3>
                  <span className="inline-flex items-center gap-1.5 text-xs font-mono-meta text-[var(--text-secondary)] shrink-0">
                    <TriageStatusDot status={t.status} />
                    {t.weight}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {t.subs.map((s) => (
                    <span
                      key={s}
                      className="text-xs px-2 py-0.5 rounded-md border border-[var(--glass-border)] text-[var(--text-secondary)]"
                    >
                      {s}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        {activePreview === 'quiz' && (
          <div className="glass-subtle p-5 space-y-4 animate-view-enter">
            <div className="flex flex-wrap justify-between gap-2 text-xs">
              <span className="font-medium text-[var(--accent-blue)]">
                Question 1 · Tree of Thought Reasoning
              </span>
              <span className="inline-flex items-center gap-1.5 font-mono-meta text-[var(--text-secondary)]">
                <TriageStatusDot status="strong" />
                <FileCheck2 className="size-3.5 text-[var(--text-muted)]" strokeWidth={1.5} aria-hidden="true" />
                Advanced_Prompting.pdf · p.5
              </span>
            </div>
            <p className="font-medium text-sm text-[var(--text-primary)]">
              How does Tree of Thought improve over linear prompting on multi-step search problems?
            </p>
            <div className="grid gap-2 text-xs">
              <div
                className="rounded-lg border p-3 text-[var(--text-primary)] font-medium flex items-center gap-2"
                style={{ background: 'var(--strong-bg)', borderColor: 'var(--strong-border)' }}
              >
                <Check className="size-4 text-[var(--accent-emerald)] shrink-0" strokeWidth={1.5} aria-hidden="true" />
                <span>Evaluates branching reasoning paths and backtracks from dead ends</span>
              </div>
              <div className="rounded-lg border border-[var(--glass-border)] p-3 text-[var(--text-muted)]">
                Skips intermediate reasoning steps to minimize output tokens
              </div>
            </div>
          </div>
        )}

        {activePreview === 'gap' && (
          <div className="grid gap-5 md:grid-cols-12 items-center animate-view-enter">
            <div className="md:col-span-4 flex items-center gap-4">
              <GlassProgressRing
                value={68}
                label="Showcase readiness"
                sublabel="Readiness"
                colorVar="var(--accent-blue)"
                size={96}
                thickness={9}
              />
              <div className="text-xs space-y-1.5">
                <p className="font-medium text-sm text-[var(--text-primary)]">Gap diagnosis</p>
                <p className="font-mono-meta text-[var(--accent-rose)]">2 weak topics</p>
                <p className="font-mono-meta text-[var(--accent-amber)]">1 medium topic</p>
                <p className="font-mono-meta text-[var(--accent-emerald)]">2 strong topics</p>
              </div>
            </div>
            <div className="md:col-span-8 space-y-3">
              <div
                className="rounded-lg border p-4 space-y-1.5"
                style={{ background: 'var(--weak-bg)', borderColor: 'var(--weak-border)' }}
              >
                <div className="flex justify-between text-xs font-mono-meta">
                  <span className="inline-flex items-center gap-1.5 text-[var(--accent-rose)]">
                    <TriageStatusDot status="weak" /> Weak · 25% accuracy
                  </span>
                  <span className="text-[var(--text-secondary)]">Priority 1.65</span>
                </div>
                <p className="text-xs text-[var(--text-primary)] leading-relaxed">
                  Missed 3 of 4 questions on Self-Critique loops and verification criteria [Notes.pdf · p.7].
                </p>
              </div>
            </div>
          </div>
        )}

        {activePreview === 'plan' && (
          <div className="grid gap-4 md:grid-cols-2 animate-view-enter">
            {[
              {
                day: 'Day 1',
                title: 'Priority focus: Weak topics',
                mins: '90 min',
                task: 'Review cited excerpts [Notes.pdf · p.7] followed by Weak-Spot Re-Test',
              },
              {
                day: 'Day 2',
                title: 'Medium consolidation and checkpoint',
                mins: '60 min',
                task: 'Solve past-paper prompts and run diagnostic verification quiz',
              },
            ].map((d) => (
              <div key={d.day} className="glass-subtle p-4 space-y-2">
                <div className="flex justify-between text-xs font-medium">
                  <span className="text-[var(--text-primary)]">
                    {d.day} · {d.title}
                  </span>
                  <span className="font-mono-meta text-[var(--accent-blue)]">{d.mins}</span>
                </div>
                <p className="text-xs text-[var(--text-secondary)]">{d.task}</p>
              </div>
            ))}
          </div>
        )}

        {activePreview === 'analytics' && (
          <div className="space-y-4 animate-view-enter">
            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="glass-subtle p-3 space-y-1">
                <p className="text-xs text-[var(--text-muted)]">Attempt 1</p>
                <p className="text-lg font-medium text-[var(--accent-rose)] font-mono-meta">40%</p>
              </div>
              <div className="glass-subtle p-3 space-y-1">
                <p className="text-xs text-[var(--text-muted)]">Attempt 2</p>
                <p className="text-lg font-medium text-[var(--accent-amber)] font-mono-meta">65%</p>
              </div>
              <div className="glass-subtle p-3 space-y-1">
                <p className="text-xs text-[var(--text-muted)]">Attempt 3</p>
                <p className="text-lg font-medium text-[var(--accent-emerald)] font-mono-meta">88%</p>
              </div>
            </div>
            <GlassProgressBar value={88} max={100} label="Mastery progression 88%" />
          </div>
        )}

        {activePreview === 'explainer' && (
          <div className="space-y-3 animate-view-enter">
            <div className="flex items-center gap-2 text-xs font-mono-meta text-[var(--text-secondary)]">
              <TriageStatusDot status="strong" />
              <BookOpen className="size-4 text-[var(--accent-blue)]" strokeWidth={1.5} aria-hidden="true" />
              <span>Grounded copilot · Strictly citing uploaded PDFs</span>
            </div>
            <div className="glass-subtle p-4 space-y-2 text-xs">
              <p className="text-[var(--text-primary)] font-medium">
                Explain Reverse Prompt Engineering based on my uploaded guide
              </p>
              <p className="text-[var(--text-secondary)] leading-relaxed">
                Reverse prompt engineering infers the underlying instruction template from a target
                output example so the workflow can be reproduced consistently [Notes.pdf · p.9].
              </p>
            </div>
          </div>
        )}
      </GlassCard>
    </section>
  );
}
