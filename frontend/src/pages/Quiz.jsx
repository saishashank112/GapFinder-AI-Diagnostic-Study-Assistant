import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileCheck2,
  Play,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import { api } from '../api';
import {
  GlassButton,
  GlassCard,
  GlassEmptyState,
  GlassInput,
  GlassPanel,
  GlassProgressBar,
  GlassSkeleton,
  TriageStatusDot,
} from '../components/glass';

function formatElapsed(seconds) {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export default function Quiz({
  documents = [],
  topics,
  selectedDocIds = [],
  onChangeSelectedDocs,
  pendingQuizTopicIds,
  onClearPendingTopicIds,
  onRefreshAll,
  onNavigate,
  onAskTopic,
}) {
  const [attempts, setAttempts] = useState([]);
  const [activeAttempt, setActiveAttempt] = useState(null);
  const [answers, setAnswers] = useState({});
  const [mode, setMode] = useState('diagnostic');
  const [selectedTopicIds, setSelectedTopicIds] = useState([]);
  const [questionsPerTopic, setQuestionsPerTopic] = useState(2);
  const [includeShortAnswer, setIncludeShortAnswer] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [errorMsg, setErrorMsg] = useState('');

  const loadAttempts = async (autoOpenLatest = false) => {
    try {
      const res = await api.listQuizAttempts();
      const list = res.attempts || [];
      setAttempts(list);
      if (autoOpenLatest && !activeAttempt && list.length > 0 && !pendingQuizTopicIds?.length) {
        handleOpenAttempt(list[0].id);
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadAttempts(true);
  }, []);

  useEffect(() => {
    if (!activeAttempt || activeAttempt.status === 'completed') return;
    const id = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(id);
  }, [activeAttempt]);

  useEffect(() => {
    if (pendingQuizTopicIds?.length) {
      setSelectedTopicIds(pendingQuizTopicIds);
      setMode('weak_focus');
      handleGenerateQuiz({
        topic_ids: pendingQuizTopicIds,
        questions_per_topic: questionsPerTopic,
        include_short_answer: includeShortAnswer,
        mode: 'weak_focus',
      });
      onClearPendingTopicIds?.();
    }
  }, [pendingQuizTopicIds]);

  const handleGenerateQuiz = async (overridePayload = null) => {
    setGenerating(true);
    setErrorMsg('');
    try {
      const payload = overridePayload || {
        topic_ids: selectedTopicIds.length > 0 ? selectedTopicIds : null,
        document_ids: selectedDocIds.length > 0 ? selectedDocIds : null,
        questions_per_topic: Number(questionsPerTopic),
        include_short_answer: includeShortAnswer,
        mode,
      };
      const attempt = await api.generateQuiz(payload);
      setActiveAttempt(attempt);
      setAnswers({});
      setElapsedSeconds(0);
      await loadAttempts();
    } catch (err) {
      setErrorMsg(err.message || 'Could not generate grounded quiz.');
    } finally {
      setGenerating(false);
    }
  };

  const handleOpenAttempt = async (attemptId) => {
    setErrorMsg('');
    try {
      const attempt = await api.getQuizAttempt(attemptId);
      setActiveAttempt(attempt);
      setElapsedSeconds(0);
      const prefilled = {};
      for (const q of attempt.questions || []) {
        if (q.student_answer) prefilled[q.id] = q.student_answer;
      }
      setAnswers(prefilled);
    } catch (err) {
      setErrorMsg(err.message || 'Failed to open quiz attempt.');
    }
  };

  const handleSubmitQuiz = async (e) => {
    e.preventDefault();
    if (!activeAttempt) return;
    setSubmitting(true);
    setErrorMsg('');
    try {
      const answerList = activeAttempt.questions.map((q) => ({
        question_id: q.id,
        answer: answers[q.id] || '',
      }));
      const evaluated = await api.submitQuiz(activeAttempt.id, answerList);
      setActiveAttempt(evaluated);
      await loadAttempts();
      await onRefreshAll();
    } catch (err) {
      setErrorMsg(err.message || 'Failed to evaluate answers.');
    } finally {
      setSubmitting(false);
    }
  };

  const toggleTopicFilter = (topicId) => {
    setSelectedTopicIds((prev) =>
      prev.includes(topicId) ? prev.filter((id) => id !== topicId) : [...prev, topicId]
    );
  };

  const scrollToQuestion = (qId) => {
    document.getElementById(`question-card-${qId}`)?.scrollIntoView({
      behavior: 'smooth',
      block: 'center',
    });
  };

  const answeredCount = activeAttempt
    ? activeAttempt.questions.filter((q) => (answers[q.id] || '').trim().length > 0).length
    : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-[28px] sm:text-[32px] font-medium text-[var(--text-primary)] tracking-[-0.02em]">
            Diagnostic Quiz &amp; Evaluator
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Questions are grounded strictly in Stage A retrieved excerpts with verifiable page citations
          </p>
        </div>
        {activeAttempt?.status === 'completed' && (
          <div className="flex flex-wrap gap-2.5">
            <GlassButton variant="primary" onClick={() => onNavigate('gap-report')}>
              View updated gap report
            </GlassButton>
            <GlassButton variant="secondary" onClick={() => onNavigate('revision-plan')}>
              Update revision plan
            </GlassButton>
          </div>
        )}
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="glass-card px-4 py-3 text-sm font-medium text-[var(--accent-rose)] flex items-center gap-2"
          style={{ background: 'var(--weak-bg)', borderColor: 'var(--weak-border)' }}
        >
          <AlertCircle className="size-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12 items-start">
        {/* Left: Configurator & History */}
        <aside className="lg:col-span-4 space-y-5">
          <GlassPanel className="p-5 space-y-4">
            <div className="flex items-center gap-2">
              <ClipboardCheck className="size-4 text-[var(--accent-blue)]" strokeWidth={1.5} aria-hidden="true" />
              <h2 className="text-base font-medium text-[var(--text-primary)]">
                Configure diagnostic quiz
              </h2>
            </div>

            <fieldset className="space-y-2">
              <legend className="text-xs font-medium text-[var(--text-muted)] mb-1">
                Assessment mode
              </legend>
              {[
                {
                  val: 'diagnostic',
                  label: 'Full syllabus diagnostic',
                  onPick: () => {
                    setMode('diagnostic');
                    setSelectedTopicIds([]);
                  },
                },
                {
                  val: 'weak_focus',
                  label: 'Weak-spot re-test (Weak & Medium)',
                  onPick: () => setMode('weak_focus'),
                },
              ].map((m) => (
                <label
                  key={m.val}
                  className={`flex items-center gap-2.5 rounded-lg border px-3 py-2.5 text-xs sm:text-sm cursor-pointer transition-colors ${
                    mode === m.val
                      ? 'border-[var(--brand-border)] text-[var(--text-primary)] font-medium'
                      : 'border-[var(--glass-border)] bg-[var(--glass-subtle)] text-[var(--text-secondary)]'
                  }`}
                  style={mode === m.val ? { background: 'var(--brand-bg)' } : undefined}
                >
                  <input
                    type="radio"
                    name="quiz_mode"
                    checked={mode === m.val}
                    onChange={m.onPick}
                  />
                  <span>{m.label}</span>
                </label>
              ))}
            </fieldset>

            {documents.length > 0 && onChangeSelectedDocs && (
              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-[var(--text-secondary)]">
                  Source PDF(s) ({selectedDocIds.length || 'All'})
                </p>
                <div className="max-h-28 overflow-y-auto space-y-1.5 pr-1">
                  {documents.map((d) => (
                    <label
                      key={d.id}
                      className="flex items-start gap-2.5 text-xs cursor-pointer rounded-lg border border-[var(--glass-border)] bg-[rgba(255,255,255,0.03)] p-2 hover:bg-[var(--glass-subtle)]"
                    >
                      <input
                        type="checkbox"
                        checked={selectedDocIds.includes(d.id)}
                        onChange={() =>
                          onChangeSelectedDocs((prev) =>
                            prev.includes(d.id) ? prev.filter((id) => id !== d.id) : [...prev, d.id]
                          )
                        }
                        className="mt-0.5"
                      />
                      <span className="text-[var(--text-secondary)] truncate">{d.filename}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            {topics.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-[var(--text-secondary)]">
                  Target Topics ({selectedTopicIds.length || 'Auto'})
                </p>
                <div className="max-h-44 overflow-y-auto space-y-1.5 pr-1">
                  {topics.map((t) => (
                    <label
                      key={t.id}
                      className="flex items-start gap-2.5 text-xs cursor-pointer rounded-lg border border-[var(--glass-border)] bg-[rgba(255,255,255,0.03)] p-2.5 hover:bg-[var(--glass-subtle)]"
                    >
                      <input
                        type="checkbox"
                        checked={selectedTopicIds.includes(t.id)}
                        onChange={() => toggleTopicFilter(t.id)}
                        className="mt-0.5"
                      />
                      <span className="text-[var(--text-secondary)]">{t.title}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="q-per-topic"
                  className="block text-xs font-semibold text-[var(--text-secondary)] mb-1"
                >
                  Questions / Topic
                </label>
                <GlassInput
                  as="select"
                  id="q-per-topic"
                  value={questionsPerTopic}
                  onChange={(e) => setQuestionsPerTopic(Number(e.target.value))}
                  className="!min-block-size-10 !py-1.5 !text-sm"
                >
                  <option value={1}>1 per topic</option>
                  <option value={2}>2 per topic</option>
                  <option value={3}>3 per topic</option>
                </GlassInput>
              </div>
              <div className="flex items-end">
                <label className="flex items-center gap-2 text-xs font-medium text-[var(--text-secondary)] cursor-pointer pb-2.5">
                  <input
                    type="checkbox"
                    checked={includeShortAnswer}
                    onChange={(e) => setIncludeShortAnswer(e.target.checked)}
                  />
                  <span>Include Short Answer</span>
                </label>
              </div>
            </div>

            {generating && <GlassProgressBar label="Generating cited quiz questions" />}

            <GlassButton
              variant="primary"
              onClick={() => handleGenerateQuiz()}
              disabled={generating || topics.length === 0}
              className="w-full"
            >
              <Play className="size-4" aria-hidden="true" />
              <span>{generating ? 'Retrieving & Generating...' : 'Generate Grounded Quiz'}</span>
            </GlassButton>
          </GlassPanel>

          {/* Past Attempts */}
          <GlassCard className="p-5 space-y-3">
            <h2 className="text-sm font-medium flex items-center gap-2 text-[var(--text-primary)]">
              <RotateCcw className="size-4 text-[var(--accent-blue)]" strokeWidth={1.5} aria-hidden="true" />
              <span>Quiz attempts ({attempts.length})</span>
            </h2>
            {attempts.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">
                No quiz attempts recorded yet
              </p>
            ) : (
              <ul className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {attempts.map((a) => {
                  const active = activeAttempt?.id === a.id;
                  return (
                    <li key={a.id}>
                      <button
                        type="button"
                        onClick={() => handleOpenAttempt(a.id)}
                        className={`w-full text-left rounded-lg border p-3 text-sm transition-colors cursor-pointer ${
                          active
                            ? 'border-[var(--brand-border)]'
                            : 'border-[var(--glass-border)] bg-[var(--glass-subtle)] hover:border-[var(--glass-border-strong)]'
                        }`}
                        style={active ? { background: 'var(--brand-bg)' } : undefined}
                      >
                        <div className="flex justify-between items-center gap-2 font-medium">
                          <span className="truncate text-[var(--text-primary)]">{a.title}</span>
                          <span
                            className="font-mono-meta text-xs shrink-0"
                            style={{
                              color:
                                a.status === 'completed'
                                  ? a.score_pct >= 80
                                    ? 'var(--accent-emerald)'
                                    : a.score_pct >= 50
                                    ? 'var(--accent-amber)'
                                    : 'var(--accent-rose)'
                                  : 'var(--accent-blue)',
                            }}
                          >
                            {a.status === 'completed' ? `${a.score_pct}%` : 'In progress'}
                          </span>
                        </div>
                        <p className="text-xs font-mono-meta text-[var(--text-muted)] mt-0.5">
                          {a.correct_count}/{a.total_questions} correct · {a.mode}
                        </p>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </GlassCard>
        </aside>

        {/* Right: Independently Scrollable Examination Canvas */}
        <section className="lg:col-span-8 lg:max-h-[calc(100dvh-10.5rem)] lg:overflow-y-auto lg:pr-2">
          {generating ? (
            <div className="space-y-4">
              <GlassSkeleton className="h-24" />
              <GlassSkeleton className="h-52" />
              <GlassSkeleton className="h-52" />
            </div>
          ) : !activeAttempt ? (
            <GlassEmptyState
              icon={ClipboardCheck}
              title={
                topics.length === 0
                  ? 'Upload Study Material First'
                  : 'Ready for Your Diagnostic Quiz'
              }
              description={
                topics.length === 0
                  ? 'Upload any syllabus or notes PDF to extract topics before generating a cited quiz.'
                  : 'Generate a new grounded diagnostic quiz on the left, or select any past attempt to inspect answers and explanations.'
              }
              actionLabel={topics.length === 0 ? 'Go to Upload & Map' : 'Generate Diagnostic Quiz'}
              onAction={() =>
                topics.length === 0 ? onNavigate('upload') : handleGenerateQuiz()
              }
            />
          ) : (
            <form onSubmit={handleSubmitQuiz} className="space-y-5">
              {/* Attempt Status & Question Navigation Strip */}
              <GlassCard elevated className="p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-semibold text-[var(--text-primary)]">
                      {activeAttempt.title}
                    </h2>
                    <p className="text-xs text-[var(--text-secondary)] mt-0.5 tabular-nums">
                      {activeAttempt.status === 'completed'
                        ? `Evaluated: ${activeAttempt.correct_count} of ${activeAttempt.total_questions} correct (${activeAttempt.score_pct}%)`
                        : `Answered ${answeredCount} of ${activeAttempt.total_questions} questions`}
                    </p>
                  </div>

                  <div className="flex items-center gap-2.5">
                    {activeAttempt.status !== 'completed' ? (
                      <span className="glass-subtle px-3 py-1.5 text-xs font-semibold tabular-nums inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
                        <Clock className="size-3.5 text-[var(--accent-blue)]" aria-hidden="true" />
                        <span>{formatElapsed(elapsedSeconds)}</span>
                      </span>
                    ) : (
                      <span
                        className="rounded-xl border px-3.5 py-1.5 text-sm font-bold tabular-nums"
                        style={
                          activeAttempt.score_pct >= 80
                            ? {
                                background: 'var(--strong-bg)',
                                borderColor: 'var(--strong-border)',
                                color: 'var(--accent-emerald)',
                              }
                            : activeAttempt.score_pct >= 50
                            ? {
                                background: 'var(--medium-bg)',
                                borderColor: 'var(--medium-border)',
                                color: 'var(--accent-amber)',
                              }
                            : {
                                background: 'var(--weak-bg)',
                                borderColor: 'var(--weak-border)',
                                color: 'var(--accent-rose)',
                              }
                        }
                      >
                        Score: {activeAttempt.score_pct}%
                      </span>
                    )}
                  </div>
                </div>

                {activeAttempt.status !== 'completed' && (
                  <GlassProgressBar
                    value={answeredCount}
                    max={Math.max(1, activeAttempt.total_questions)}
                    label="Quiz completion progress"
                  />
                )}

                {/* Quick Question Navigator */}
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <span className="text-[11px] font-medium text-[var(--text-muted)] mr-1">
                    Jump to:
                  </span>
                  {activeAttempt.questions.map((q, qIdx) => {
                    const hasAns = (answers[q.id] || '').trim().length > 0;
                    const done = activeAttempt.status === 'completed';
                    return (
                      <button
                        key={q.id}
                        type="button"
                        onClick={() => scrollToQuestion(q.id)}
                        className="size-7 rounded-lg border text-xs font-semibold tabular-nums cursor-pointer transition-colors"
                        style={
                          done
                            ? q.is_correct
                              ? {
                                  background: 'var(--strong-bg)',
                                  borderColor: 'var(--strong-border)',
                                  color: 'var(--accent-emerald)',
                                }
                              : {
                                  background: 'var(--weak-bg)',
                                  borderColor: 'var(--weak-border)',
                                  color: 'var(--accent-rose)',
                                }
                            : hasAns
                            ? {
                                background: 'var(--brand-bg)',
                                borderColor: 'var(--brand-border)',
                                color: 'var(--accent-blue)',
                              }
                            : {
                                background: 'var(--glass-subtle)',
                                borderColor: 'var(--glass-border)',
                                color: 'var(--text-secondary)',
                              }
                        }
                      >
                        {qIdx + 1}
                      </button>
                    );
                  })}
                </div>
              </GlassCard>

              {/* Question Cards */}
              {activeAttempt.questions.map((q, idx) => {
                const isDone = activeAttempt.status === 'completed';
                return (
                  <GlassCard
                    as="article"
                    key={q.id}
                    id={`question-card-${q.id}`}
                    className="p-5 sm:p-6 space-y-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-medium text-[var(--accent-blue)] font-mono-meta">
                        Question {idx + 1} · {q.topic_title}
                      </span>
                      <span className="inline-flex items-center gap-1.5 rounded-md border border-[var(--glass-border)] bg-[var(--glass-subtle)] px-2.5 py-1 text-xs font-mono-meta text-[var(--text-secondary)]">
                        <TriageStatusDot status="strong" />
                        <FileCheck2 className="size-3.5 text-[var(--text-muted)]" strokeWidth={1.5} aria-hidden="true" />
                        <span>{q.citation}</span>
                      </span>
                    </div>

                    <p className="font-medium text-[15px] text-[var(--text-primary)] prose-measure leading-relaxed">
                      {q.question_text}
                    </p>

                    {q.question_type === 'mcq' ? (
                      <fieldset disabled={isDone} className="space-y-2.5">
                        <legend className="visually-hidden">
                          Answer options for question {idx + 1}
                        </legend>
                        {q.options.map((opt, optIdx) => {
                          const isSelected = answers[q.id] === opt;
                          const isCorrectOpt = isDone && q.correct_answer === opt;
                          const isWrongSelected = isDone && isSelected && !q.is_correct;

                          let styleOverride = {
                            background: 'var(--glass-subtle)',
                            borderColor: 'var(--glass-border)',
                          };
                          if (isCorrectOpt) {
                            styleOverride = {
                              background: 'var(--strong-bg)',
                              borderColor: 'var(--strong-border)',
                            };
                          } else if (isWrongSelected) {
                            styleOverride = {
                              background: 'var(--weak-bg)',
                              borderColor: 'var(--weak-border)',
                            };
                          } else if (isSelected) {
                            styleOverride = {
                              background: 'var(--brand-bg)',
                              borderColor: 'var(--brand-border)',
                            };
                          }

                          return (
                            <label
                              key={optIdx}
                              className="flex items-start gap-3 rounded-lg border p-3.5 text-sm cursor-pointer transition-colors hover:border-[var(--glass-border-strong)]"
                              style={styleOverride}
                            >
                              <input
                                type="radio"
                                name={`q_${q.id}`}
                                value={opt}
                                checked={isSelected}
                                onChange={() =>
                                  setAnswers((prev) => ({ ...prev, [q.id]: opt }))
                                }
                                className="mt-0.5"
                              />
                              <span className="flex-1 text-[var(--text-primary)]">{opt}</span>
                              {isCorrectOpt && (
                                <CheckCircle2
                                  className="size-4 text-[var(--accent-emerald)] shrink-0"
                                  aria-label="Correct option"
                                />
                              )}
                              {isWrongSelected && (
                                <XCircle
                                  className="size-4 text-[var(--accent-rose)] shrink-0"
                                  aria-label="Your incorrect selection"
                                />
                              )}
                            </label>
                          );
                        })}
                      </fieldset>
                    ) : (
                      <div className="space-y-1.5">
                        <label
                          htmlFor={`short_${q.id}`}
                          className="block text-xs font-semibold text-[var(--text-secondary)]"
                        >
                          Short Answer (evaluated against {q.citation})
                        </label>
                        <GlassInput
                          as="textarea"
                          id={`short_${q.id}`}
                          rows={3}
                          disabled={isDone}
                          value={answers[q.id] || ''}
                          onChange={(e) =>
                            setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                          }
                          placeholder="Write your explanation using concepts from your uploaded study material..."
                        />
                      </div>
                    )}

                    {isDone && (
                      <div
                        className="rounded-xl border p-4 text-sm space-y-2"
                        style={
                          q.is_correct
                            ? {
                                background: 'var(--strong-bg)',
                                borderColor: 'var(--strong-border)',
                              }
                            : {
                                background: 'var(--weak-bg)',
                                borderColor: 'var(--weak-border)',
                              }
                        }
                      >
                        <div className="flex items-center justify-between gap-2 font-semibold">
                          <span className="flex items-center gap-1.5">
                            {q.is_correct ? (
                              <>
                                <CheckCircle2
                                  className="size-4 text-[var(--accent-emerald)]"
                                  aria-hidden="true"
                                />
                                <span className="text-[var(--accent-emerald)]">Correct</span>
                              </>
                            ) : (
                              <>
                                <AlertCircle
                                  className="size-4 text-[var(--accent-rose)]"
                                  aria-hidden="true"
                                />
                                <span className="text-[var(--accent-rose)]">Needs Review</span>
                              </>
                            )}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              onAskTopic({ id: q.topic_id, title: q.topic_title })
                            }
                            className="text-xs font-medium text-[var(--accent-blue)] hover:underline cursor-pointer"
                          >
                            Explain this topic
                          </button>
                        </div>
                        <p className="text-[var(--text-primary)] prose-measure text-[13px] leading-relaxed">
                          {q.evaluation_feedback || q.explanation}
                        </p>
                      </div>
                    )}

                    {q.source_excerpt && (
                      <details className="text-xs">
                        <summary className="cursor-pointer font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)]">
                          Inspect Stage A Source Excerpt ({q.citation})
                        </summary>
                        <blockquote className="mt-2 glass-subtle p-3.5 text-[var(--text-secondary)] leading-relaxed">
                          {q.source_excerpt}
                        </blockquote>
                      </details>
                    )}
                  </GlassCard>
                );
              })}

              {activeAttempt.status !== 'completed' && (
                <div className="flex justify-end pt-2">
                  <GlassButton
                    type="submit"
                    variant="primary"
                    disabled={submitting}
                    className="!px-6 !py-3"
                  >
                    {submitting ? 'Evaluating Answers...' : 'Submit Quiz & Diagnose Gaps'}
                  </GlassButton>
                </div>
              )}
            </form>
          )}
        </section>
      </div>
    </div>
  );
}
