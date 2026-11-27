import React, { useState } from 'react';
import {
  Compass,
  Gauge,
  Layers,
  LineChart,
  ShieldCheck,
  Stethoscope,
  Target,
} from 'lucide-react';
import { GlassButton, GlassCard, GlassModal } from '../../components/glass';

const WHY_PILLARS = [
  {
    title: 'Learn with direction',
    desc: 'Replace passive re-reading with a structured map of every syllabus unit and exam weight',
    icon: Compass,
  },
  {
    title: 'Identify knowledge gaps early',
    desc: 'Uncover misunderstandings days before the exam instead of discovering them on test day',
    icon: Target,
  },
  {
    title: 'Focus on high-priority concepts',
    desc: 'Past-paper frequency combines with your accuracy so high-impact weak topics come first',
    icon: Layers,
  },
  {
    title: 'Revise intelligently',
    desc: 'Adaptive schedules automatically shrink mastered topics as your re-test scores rise',
    icon: Gauge,
  },
  {
    title: 'Grounded study assistance',
    desc: 'Every quiz question and explanation cites your own PDFs with Stage A verification',
    icon: ShieldCheck,
  },
  {
    title: 'Measure your progress',
    desc: 'Watch Weak topics move to Strong across attempts with clear, objective metrics',
    icon: LineChart,
  },
];

const FAQS = [
  {
    q: 'What is GapFinder AI?',
    a: 'GapFinder AI is a diagnostic study assistant that ingests your syllabus, notes, textbooks, and past papers, quizzes you using strictly retrieved material, identifies Weak/Medium/Strong topics, and builds an adaptive revision schedule.',
  },
  {
    q: 'How does topic extraction work?',
    a: 'Uploaded PDFs and text documents are parsed page-by-page using PyMuPDF layout and heading detection combined with structured parsing and TF-IDF keyphrase analysis (or Gemini 4 Hydrogen when an API key is configured) to extract topics, subtopics, and past-paper exam frequency.',
  },
  {
    q: 'Which file formats are supported?',
    a: 'GapFinder AI supports text-searchable PDF files (.pdf), plain text files (.txt), and Markdown notes (.md) categorized as Study Material, Syllabus, or Past Exam Papers.',
  },
  {
    q: 'How are knowledge gaps identified?',
    a: 'After you submit a diagnostic quiz, each topic is scored and classified into Weak (<50% accuracy), Medium (50–79%), or Strong (≥80%), paired with a priority score combining your knowledge deficit and past-paper frequency.',
  },
  {
    q: 'How does the AI topic explainer work?',
    a: 'The Explain This Topic assistant uses a strict two-stage RAG pipeline: Stage A deterministically retrieves the top matching passages from ChromaDB, and Stage B synthesizes an explanation strictly from those excerpts.',
  },
  {
    q: 'Are explanations grounded in uploaded materials?',
    a: 'Yes. Every explanation includes inline citations (such as Filename.pdf, Page X) and expandable Stage A retrieved excerpts. If your uploaded files do not cover a question, the guardrail declines to answer rather than guessing from outside knowledge.',
  },
  {
    q: 'Can I generate personalized revision plans?',
    a: 'Yes. Enter the number of days until your exam and your available study hours per day to generate a prioritized daily timetable that automatically recalibrates after follow-up re-tests.',
  },
  {
    q: 'How do I track my learning progress?',
    a: 'The Progress Analytics dashboard charts your quiz score trajectory across attempts and tracks per-topic mastery improvements from your first diagnostic attempt to your latest re-test.',
  },
];

export function WhyGapFinderSection() {
  return (
    <section
      id="why-gapfinder"
      tabIndex={-1}
      className="reveal-section py-20 px-4 sm:px-6 mx-auto max-w-7xl space-y-10"
    >
      <div className="max-w-2xl space-y-2">
        <p className="text-sm text-[var(--accent-blue)]">Why GapFinder AI</p>
        <h2 className="text-3xl sm:text-4xl font-medium text-[var(--text-primary)] tracking-[-0.025em]">
          Less guesswork. More understanding
        </h2>
      </div>

      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {WHY_PILLARS.map((item) => {
          const Icon = item.icon;
          return (
            <GlassCard key={item.title} interactive className="p-6 space-y-3">
              <Icon className="size-4 text-[var(--accent-blue)]" strokeWidth={1.5} aria-hidden="true" />
              <h3 className="font-medium text-base text-[var(--text-primary)]">{item.title}</h3>
              <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                {item.desc}
              </p>
            </GlassCard>
          );
        })}
      </div>
    </section>
  );
}

export function FinalCtaSection({ onStartJourney }) {
  return (
    <section className="reveal-section py-16 px-4 sm:px-6 mx-auto max-w-5xl">
      <GlassCard
        elevated
        className="p-8 sm:p-12 flex flex-col md:flex-row md:items-center justify-between gap-6"
      >
        <div className="space-y-2.5 max-w-xl">
          <h2 className="text-2xl sm:text-3xl font-medium text-[var(--text-primary)] tracking-[-0.02em]">
            Your next exam deserves a smarter strategy
          </h2>
          <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
            Stop guessing what to study. Diagnose what you know, isolate what you don&apos;t,
            and build a grounded revision plan.
          </p>
        </div>
        <div className="shrink-0">
          <GlassButton
            variant="primary"
            onClick={onStartJourney}
            className="!min-block-size-11 !py-2.5 !px-6 !text-sm"
          >
            Start Learning Free
          </GlassButton>
        </div>
      </GlassCard>
    </section>
  );
}

export function FaqSection() {
  return (
    <section
      id="faq"
      tabIndex={-1}
      aria-labelledby="faq-heading"
      className="reveal-section py-20 px-4 sm:px-6 mx-auto max-w-4xl space-y-8"
    >
      <div className="space-y-2">
        <p className="text-sm text-[var(--accent-blue)]">FAQ</p>
        <h2 id="faq-heading" className="text-3xl sm:text-4xl font-medium text-[var(--text-primary)] tracking-[-0.025em]">
          Frequently asked questions
        </h2>
      </div>

      <div className="faq-accordion space-y-3">
        {FAQS.map((item) => (
          <details key={item.q}>
            <summary>{item.q}</summary>
            <div className="px-5 pb-5 pt-0 text-sm text-[var(--text-secondary)] leading-relaxed">
              {item.a}
            </div>
          </details>
        ))}
      </div>
    </section>
  );
}

export function LandingFooter({ onSignIn, onGetStarted }) {
  const [infoModal, setInfoModal] = useState(null);

  return (
    <footer className="border-t border-[var(--glass-border)] bg-[var(--glass-nav)] backdrop-blur-xl mt-12">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 py-12 grid gap-8 sm:grid-cols-2 lg:grid-cols-4 text-sm">
        <div className="space-y-3">
          <div className="flex items-center gap-2.5">
            <div className="size-8 rounded-lg grid place-items-center border border-[var(--glass-border-strong)] bg-[var(--bg-tertiary)]">
              <Stethoscope className="size-4 text-[var(--accent-blue)]" strokeWidth={1.5} aria-hidden="true" />
            </div>
            <span className="font-medium text-base text-[var(--text-primary)]">GapFinder AI</span>
          </div>
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            Diagnostic study platform turning your own materials into cited quizzes, gap reports,
            and adaptive revision schedules.
          </p>
        </div>

        <div className="space-y-2.5">
          <p className="text-xs font-medium text-[var(--text-muted)]">
            Product
          </p>
          <ul className="space-y-1.5 text-xs text-[var(--text-secondary)]">
            <li>
              <a href="#home" className="hover:text-[var(--text-primary)]">
                Home
              </a>
            </li>
            <li>
              <a href="#how-it-works" className="hover:text-[var(--text-primary)]">
                How it works
              </a>
            </li>
            <li>
              <a href="#showcase" className="hover:text-[var(--text-primary)]">
                Product preview
              </a>
            </li>
            <li>
              <a href="#faq" className="hover:text-[var(--text-primary)]">
                FAQ
              </a>
            </li>
          </ul>
        </div>

        <div className="space-y-2.5">
          <p className="text-xs font-medium text-[var(--text-muted)]">
            Capabilities
          </p>
          <ul className="space-y-1.5 text-xs text-[var(--text-secondary)]">
            <li>
              <a href="#features" className="hover:text-[var(--text-primary)]">
                Topic extraction
              </a>
            </li>
            <li>
              <a href="#features" className="hover:text-[var(--text-primary)]">
                Cited quizzes
              </a>
            </li>
            <li>
              <a href="#features" className="hover:text-[var(--text-primary)]">
                Gap diagnosis
              </a>
            </li>
            <li>
              <a href="#features" className="hover:text-[var(--text-primary)]">
                Revision plans
              </a>
            </li>
          </ul>
        </div>

        <div className="space-y-2.5">
          <p className="text-xs font-medium text-[var(--text-muted)]">
            Account and legal
          </p>
          <ul className="space-y-1.5 text-xs text-[var(--text-secondary)]">
            <li>
              <button type="button" onClick={onSignIn} className="hover:text-[var(--text-primary)] cursor-pointer">
                Sign In
              </button>
            </li>
            <li>
              <button type="button" onClick={onGetStarted} className="hover:text-[var(--text-primary)] cursor-pointer">
                Create Free Account
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => setInfoModal('contact')}
                className="hover:text-[var(--text-primary)] cursor-pointer"
              >
                Contact
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => setInfoModal('privacy')}
                className="hover:text-[var(--text-primary)] cursor-pointer"
              >
                Privacy Policy
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => setInfoModal('terms')}
                className="hover:text-[var(--text-primary)] cursor-pointer"
              >
                Terms of Service
              </button>
            </li>
          </ul>
        </div>
      </div>

      <div className="border-t border-[var(--glass-border)] py-5 px-4 sm:px-6 text-center text-xs text-[var(--text-muted)]">
        © {new Date().getFullYear()} GapFinder AI. Built for measurable, grounded learning.
      </div>

      <GlassModal
        isOpen={Boolean(infoModal)}
        onClose={() => setInfoModal(null)}
        title={
          infoModal === 'privacy'
            ? 'Privacy Policy'
            : infoModal === 'terms'
            ? 'Terms of Service'
            : 'Contact GapFinder AI'
        }
      >
        <div className="text-sm text-[var(--text-secondary)] space-y-3 leading-relaxed">
          {infoModal === 'privacy' && (
            <>
              <p>
                Documents uploaded to GapFinder AI are stored locally per authenticated user account
                and indexed in ChromaDB strictly filtered by your user ID.
              </p>
              <p>
                When a Google Gemini API key is configured in Settings, only the retrieved Stage A
                context passages needed for your requested quiz, gap reason, or explanation are
                sent with storage disabled (`store=False`).
              </p>
            </>
          )}
          {infoModal === 'terms' && (
            <>
              <p>
                GapFinder AI is an educational diagnostic study tool designed to analyze user-uploaded
                course materials and generate cited practice assessments.
              </p>
              <p>
                Always verify critical exam requirements against your official course syllabus and
                instructor guidelines.
              </p>
            </>
          )}
          {infoModal === 'contact' && (
            <>
              <p>
                Need help or want to test with demo credentials? Sign in using{' '}
                <code>student@demo.com</code> / <code>demo123</code> or create a new student account.
              </p>
              <p className="text-xs text-[var(--text-muted)]">
                Support &amp; Feedback: support@gapfinder.ai
              </p>
            </>
          )}
        </div>
      </GlassModal>
    </footer>
  );
}
