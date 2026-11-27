import React from 'react';
import { CalendarClock, FileCheck2 } from 'lucide-react';
import {
  GlassButton,
  GlassCard,
  GlassProgressRing,
  TriageStatusDot,
} from '../../components/glass';

const TRIAGE_TOPICS = [
  {
    name: 'Adiabatic Processes',
    score: '32%',
    tier: 'Weak',
    color: 'var(--accent-rose)',
    width: '32%',
  },
  {
    name: 'Entropy & Second Law',
    score: '64%',
    tier: 'Medium',
    color: 'var(--accent-amber)',
    width: '64%',
  },
  {
    name: 'Carnot Cycle Efficiency',
    score: '88%',
    tier: 'Strong',
    color: 'var(--accent-emerald)',
    width: '88%',
  },
];

export default function HeroSection({ onStartFree, onExploreHow }) {
  return (
    <section
      id="home"
      tabIndex={-1}
      className="pt-12 pb-20 sm:pt-20 sm:pb-24 px-4 sm:px-6"
    >
      <div className="mx-auto max-w-7xl grid gap-12 lg:grid-cols-12 items-center">
        {/* Asymmetric Split Left: Headline, Value & Two Actions on Calm Space */}
        <div className="lg:col-span-6 space-y-6 text-left">
          <h1 className="hero-stagger-1 text-4xl sm:text-5xl xl:text-[56px] font-medium tracking-[-0.03em] text-[var(--text-primary)] leading-[1.06]">
            Stop Studying Everything.
            <br />
            <span className="text-[var(--accent-blue)]">Start Mastering What Matters</span>
          </h1>

          <p className="hero-stagger-2 text-base sm:text-lg text-[var(--text-secondary)] max-w-[34rem] leading-relaxed">
            Turn your study materials into an intelligent learning system. Discover knowledge gaps,
            understand difficult concepts, and build personalized revision strategies with AI.
          </p>

          <div className="hero-stagger-3 flex flex-wrap items-center gap-3 pt-1">
            <GlassButton
              variant="primary"
              onClick={onStartFree}
              className="!min-block-size-11 !py-2.5 !px-5 !text-sm"
            >
              Start Learning Free
            </GlassButton>
            <GlassButton
              variant="secondary"
              onClick={onExploreHow}
              className="!min-block-size-11 !py-2.5 !px-5 !text-sm"
            >
              Explore How It Works
            </GlassButton>
          </div>
        </div>

        {/* Asymmetric Split Right: Grounded Frosted-Glass Diagnostic Triage Stage */}
        <div className="lg:col-span-6 hero-stagger-4">
          <GlassCard elevated className="p-5 sm:p-6 space-y-5">
            {/* Document Window Header */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[var(--glass-border)]">
              <div className="flex items-center gap-2 text-xs font-mono-meta text-[var(--text-secondary)]">
                <TriageStatusDot status="brand" />
                <span>Thermodynamics_Notes.pdf · 14 pages</span>
              </div>
              <span className="text-xs font-mono-meta text-[var(--text-muted)]">
                Stage A retrieved · Stage B verified
              </span>
            </div>

            {/* Moment: Diagnostic Triage Matrix */}
            <div className="grid gap-5 sm:grid-cols-12 items-center">
              <div className="sm:col-span-5 flex items-center gap-4">
                <GlassProgressRing
                  value={74}
                  label="Exam readiness score"
                  sublabel="Readiness"
                  colorVar="var(--accent-blue)"
                  size={88}
                  thickness={8}
                />
                <div className="space-y-1">
                  <p className="text-xs text-[var(--text-muted)]">Diagnostic report</p>
                  <p className="text-base font-medium text-[var(--text-primary)]">
                    3 topics tested
                  </p>
                  <p className="text-xs font-mono-meta text-[var(--text-secondary)]">
                    1 weak · 1 medium · 1 strong
                  </p>
                </div>
              </div>

              {/* Triage Breakdown Bars */}
              <div className="sm:col-span-7 glass-subtle p-4 space-y-3">
                {TRIAGE_TOPICS.map((t) => (
                  <div key={t.name} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="flex items-center gap-2 text-[var(--text-primary)] truncate">
                        <TriageStatusDot status={t.tier} />
                        <span className="truncate">{t.name}</span>
                      </span>
                      <span className="font-mono-meta text-[var(--text-secondary)] shrink-0">
                        {t.score}
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[rgba(255,255,255,0.06)] overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{ width: t.width, backgroundColor: t.color }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Grounded Citation + Revision Split Row (nested 12px cards inside 16px window) */}
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="glass-subtle p-4 space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-[var(--text-muted)]">Quiz citation check</span>
                  <span className="inline-flex items-center gap-1.5 font-mono-meta text-[var(--text-secondary)]">
                    <FileCheck2 className="size-3.5 text-[var(--accent-blue)]" strokeWidth={1.5} aria-hidden="true" />
                    Notes.pdf · p.4
                  </span>
                </div>
                <p className="text-[13px] text-[var(--text-primary)] leading-snug">
                  Why does gas temperature fall during adiabatic expansion?
                </p>
              </div>

              <div className="glass-subtle p-4 space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 text-[var(--text-muted)]">
                    <CalendarClock className="size-3.5 text-[var(--accent-blue)]" strokeWidth={1.5} aria-hidden="true" />
                    Priority plan
                  </span>
                  <span className="font-mono-meta text-[var(--accent-blue)]">Day 1 · 60 min</span>
                </div>
                <p className="text-[13px] text-[var(--text-secondary)] leading-snug">
                  Review adiabatic work derivation before scheduled re-test
                </p>
              </div>
            </div>
          </GlassCard>
        </div>
      </div>
    </section>
  );
}
