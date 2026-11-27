import React from 'react';
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  CalendarClock,
  Check,
  ClipboardCheck,
  FileCheck2,
  Layers,
  Stethoscope,
  TrendingUp,
  X,
} from 'lucide-react';
import { GlassCard, TriageStatusDot } from '../../components/glass';

const STUDENT_PROBLEMS = [
  'Studying entire textbooks cover to cover without knowing exam weight',
  'Discovering weak concepts during the exam instead of days earlier',
  'Practicing questions without grounded citations showing why mistakes happen',
  'Revising every chapter equally instead of triaging by score and priority',
  'Spending limited study hours re-reading topics already mastered',
];

const FEATURES = [
  {
    title: 'Knowledge Gap Detection',
    span: 'lg:col-span-6',
    description:
      'Sort every syllabus topic into Weak (<50%), Medium (50–79%), and Strong (≥80%) tiers with diagnostic reasoning grounded in your quiz attempts.',
    icon: Stethoscope,
    preview: (
      <div className="glass-subtle p-4 space-y-2.5 text-xs font-mono-meta">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[var(--accent-rose)]">
            <TriageStatusDot status="weak" /> Weak · 33%
          </span>
          <span className="inline-flex items-center gap-1.5 text-[var(--accent-amber)]">
            <TriageStatusDot status="medium" /> Medium · 65%
          </span>
          <span className="inline-flex items-center gap-1.5 text-[var(--accent-emerald)]">
            <TriageStatusDot status="strong" /> Strong · 92%
          </span>
        </div>
        <div className="h-1.5 rounded-full overflow-hidden flex bg-[rgba(255,255,255,0.06)]">
          <div className="w-1/3 bg-[var(--accent-rose)]" />
          <div className="w-1/3 bg-[var(--accent-amber)]" />
          <div className="w-1/3 bg-[var(--accent-emerald)]" />
        </div>
      </div>
    ),
  },
  {
    title: 'Cited Diagnostic Quizzes',
    span: 'lg:col-span-6',
    description:
      'Generate MCQ and short-answer questions strictly from Stage A retrieved excerpts—every question carries its exact source filename and page number.',
    icon: ClipboardCheck,
    preview: (
      <div className="glass-subtle p-4 space-y-2 text-xs">
        <div className="flex items-center justify-between font-mono-meta text-[var(--text-secondary)]">
          <span className="text-[var(--accent-blue)]">Question 2 · MCQ</span>
          <span className="inline-flex items-center gap-1.5">
            <TriageStatusDot status="strong" />
            <FileCheck2 className="size-3.5 text-[var(--text-muted)]" strokeWidth={1.5} aria-hidden="true" />
            Chapter2.pdf · p.7
          </span>
        </div>
        <p className="text-[var(--text-secondary)] truncate">
          Evaluates answers with cited feedback from your uploaded PDF
        </p>
      </div>
    ),
  },
  {
    title: 'Smart Topic Extraction',
    span: 'lg:col-span-4',
    description:
      'Upload PDFs, lecture notes, textbooks, and past papers to detect headings, map subtopics, and score exam weightage.',
    icon: Layers,
    preview: (
      <div className="glass-subtle p-3.5 space-y-2 text-xs">
        <div className="flex justify-between text-[var(--text-primary)]">
          <span className="font-medium">1. Neural Networks</span>
          <span className="font-mono-meta text-[var(--accent-blue)]">5 subtopics</span>
        </div>
        <div className="flex gap-1.5 flex-wrap text-[var(--text-muted)] font-mono-meta text-[11px]">
          <span className="px-2 py-0.5 rounded bg-[rgba(255,255,255,0.04)]">Backprop</span>
          <span className="px-2 py-0.5 rounded bg-[rgba(255,255,255,0.04)]">Loss Gradient</span>
        </div>
      </div>
    ),
  },
  {
    title: 'Adaptive Revision Plans',
    span: 'lg:col-span-4',
    description:
      'Allocate your remaining days and daily hours around weak, high-weightage topics and recalibrate after each re-test.',
    icon: CalendarClock,
    preview: (
      <div className="glass-subtle p-3.5 space-y-1.5 text-xs">
        <div className="flex justify-between text-[var(--text-primary)]">
          <span className="font-medium">Day 1 · High priority</span>
          <span className="font-mono-meta text-[var(--accent-blue)]">90 min</span>
        </div>
        <p className="font-mono-meta text-[11px] text-[var(--text-muted)]">
          Priority = (1 − Accuracy) × (1 + 0.2 × Weight)
        </p>
      </div>
    ),
  },
  {
    title: 'Grounded Topic Explainer',
    span: 'lg:col-span-4',
    description:
      'Ask follow-up questions in a study copilot that retrieves passages from your uploaded files and declines out-of-scope queries.',
    icon: BookOpen,
    preview: (
      <div className="glass-subtle p-3.5 space-y-1.5 text-xs">
        <span className="inline-flex items-center gap-1.5 font-mono-meta text-[var(--accent-blue)]">
          <TriageStatusDot status="strong" /> Stage A retrieval → Stage B synthesis
        </span>
        <p className="text-[var(--text-secondary)]">
          Answers strictly from cited material excerpts
        </p>
      </div>
    ),
  },
  {
    title: 'Progress Analytics',
    span: 'lg:col-span-12',
    description:
      'Track attempt-over-attempt quiz score progression, per-topic mastery deltas, and completed revision sessions in one unified timeline.',
    icon: BarChart3,
    preview: (
      <div className="glass-subtle p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs font-mono-meta">
        <span className="text-[var(--text-secondary)]">Attempt 1 → Attempt 3 trajectory</span>
        <span className="inline-flex items-center gap-1.5 font-medium text-[var(--accent-emerald)]">
          <TrendingUp className="size-4" strokeWidth={1.5} aria-hidden="true" />
          40% → 86% (+46% improvement)
        </span>
      </div>
    ),
  },
];

export function ProblemSolutionSection() {
  return (
    <section
      id="problem-solution"
      tabIndex={-1}
      className="reveal-section py-20 px-4 sm:px-6 mx-auto max-w-7xl space-y-10"
    >
      <div className="max-w-2xl space-y-2">
        <p className="text-sm text-[var(--accent-blue)]">The study blindspot</p>
        <h2 className="text-3xl sm:text-4xl font-medium text-[var(--text-primary)] tracking-[-0.025em]">
          You&apos;re not bad at studying. You&apos;re studying without direction
        </h2>
      </div>

      <div className="grid gap-6 lg:grid-cols-12 items-stretch">
        {/* Problem Card */}
        <GlassCard className="lg:col-span-6 p-6 space-y-5">
          <div className="flex items-center gap-2.5">
            <TriageStatusDot status="weak" />
            <h3 className="text-base font-medium text-[var(--text-primary)]">
              Why passive revision fails
            </h3>
          </div>
          <ul className="space-y-3 text-sm text-[var(--text-secondary)]">
            {STUDENT_PROBLEMS.map((prob) => (
              <li key={prob} className="flex items-start gap-2.5">
                <X className="size-4 shrink-0 text-[var(--accent-rose)] mt-0.5" strokeWidth={1.5} aria-hidden="true" />
                <span>{prob}</span>
              </li>
            ))}
          </ul>
        </GlassCard>

        {/* Solution Bridge */}
        <GlassCard elevated className="lg:col-span-6 p-6 flex flex-col justify-between space-y-6">
          <div className="space-y-3">
            <div className="flex items-center gap-2.5">
              <TriageStatusDot status="strong" />
              <h3 className="text-base font-medium text-[var(--text-primary)]">
                GapFinder AI: Diagnostic triage for your coursework
              </h3>
            </div>
            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
              Instead of waiting passively for questions you do not know to ask, GapFinder AI tests
              your understanding directly against your uploaded files, identifies exact knowledge
              deficits, and builds a prioritized revision schedule that updates as you improve.
            </p>
          </div>

          <div className="glass-subtle p-4 flex flex-wrap items-center justify-between gap-2 text-xs font-mono-meta text-[var(--text-secondary)]">
            <span className="text-[var(--text-primary)]">Upload PDFs</span>
            <ArrowRight className="size-4 text-[var(--text-muted)]" strokeWidth={1.5} aria-hidden="true" />
            <span className="text-[var(--text-primary)]">Diagnostic Quiz</span>
            <ArrowRight className="size-4 text-[var(--text-muted)]" strokeWidth={1.5} aria-hidden="true" />
            <span className="text-[var(--accent-rose)]">Gap Diagnosis</span>
            <ArrowRight className="size-4 text-[var(--text-muted)]" strokeWidth={1.5} aria-hidden="true" />
            <span className="inline-flex items-center gap-1.5 text-[var(--accent-emerald)]">
              <Check className="size-4" strokeWidth={1.5} aria-hidden="true" /> Adaptive Mastery
            </span>
          </div>
        </GlassCard>
      </div>
    </section>
  );
}

export function FeaturesSection() {
  return (
    <section
      id="features"
      tabIndex={-1}
      className="reveal-section py-20 px-4 sm:px-6 mx-auto max-w-7xl space-y-10"
    >
      <div className="max-w-2xl space-y-2">
        <p className="text-sm text-[var(--accent-blue)]">Platform capabilities</p>
        <h2 className="text-3xl sm:text-4xl font-medium text-[var(--text-primary)] tracking-[-0.025em]">
          Built on verifiable retrieval and diagnostic assessment
        </h2>
      </div>

      <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-12">
        {FEATURES.map((feat) => {
          const Icon = feat.icon;
          return (
            <GlassCard
              key={feat.title}
              interactive
              className={`${feat.span} p-6 flex flex-col justify-between gap-5`}
            >
              <div className="space-y-3">
                <div className="size-9 rounded-lg grid place-items-center border border-[var(--glass-border-strong)] bg-[var(--glass-subtle)]">
                  <Icon className="size-4 text-[var(--accent-blue)]" strokeWidth={1.5} aria-hidden="true" />
                </div>
                <h3 className="text-base font-medium text-[var(--text-primary)]">
                  {feat.title}
                </h3>
                <p className="text-sm text-[var(--text-secondary)] leading-relaxed prose-measure">
                  {feat.description}
                </p>
              </div>
              {feat.preview}
            </GlassCard>
          );
        })}
      </div>
    </section>
  );
}
