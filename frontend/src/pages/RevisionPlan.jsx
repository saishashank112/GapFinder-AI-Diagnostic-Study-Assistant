import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  Clock,
  FileCheck2,
  MessageSquareText,
  RefreshCw,
} from 'lucide-react';
import { api } from '../api';
import {
  GlassButton,
  GlassCard,
  GlassEmptyState,
  GlassInput,
  GlassProgressBar,
  TriageStatusDot,
} from '../components/glass';

export default function RevisionPlan({
  revisionPlan,
  onPlanUpdated,
  onAskTopic,
  onNavigate,
}) {
  const [daysAvailable, setDaysAvailable] = useState(revisionPlan?.days_available || 5);
  const [hoursPerDay, setHoursPerDay] = useState(revisionPlan?.hours_per_day || 2);
  const [generating, setGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [completedSessions, setCompletedSessions] = useState({});

  const planStorageKey = revisionPlan?.id ? `gapfinder_plan_done_${revisionPlan.id}` : null;

  useEffect(() => {
    if (!planStorageKey) {
      setCompletedSessions({});
      return;
    }
    try {
      const saved = localStorage.getItem(planStorageKey);
      setCompletedSessions(saved ? JSON.parse(saved) : {});
    } catch {
      setCompletedSessions({});
    }
  }, [planStorageKey]);

  const toggleSessionDone = (dayNum, sessIdx) => {
    const key = `${dayNum}_${sessIdx}`;
    setCompletedSessions((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      if (planStorageKey) {
        try {
          localStorage.setItem(planStorageKey, JSON.stringify(next));
        } catch {}
      }
      return next;
    });
  };

  const handleGenerate = async (e) => {
    e.preventDefault();
    setGenerating(true);
    setErrorMsg('');
    try {
      const plan = await api.generateRevisionPlan(
        Number(daysAvailable),
        Number(hoursPerDay)
      );
      onPlanUpdated(plan);
    } catch (err) {
      setErrorMsg(err.message || 'Could not generate revision plan.');
    } finally {
      setGenerating(false);
    }
  };

  const totalSessions = (revisionPlan?.schedule || []).reduce(
    (sum, day) => sum + (day.sessions?.length || 0),
    0
  );
  const completedCount = Object.values(completedSessions).filter(Boolean).length;
  const completionPct =
    totalSessions > 0 ? Math.round((completedCount / totalSessions) * 100) : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-[28px] sm:text-[32px] font-medium text-[var(--text-primary)] tracking-[-0.02em]">
            Adaptive Revision Plan
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Weakest and highest-weightage topics are scheduled first within your study budget
          </p>
        </div>
        <GlassButton variant="secondary" onClick={() => onNavigate('quiz')} className="shrink-0">
          <RefreshCw className="size-4 text-[var(--accent-blue)]" strokeWidth={1.5} aria-hidden="true" />
          <span>Re-test weak topics</span>
        </GlassButton>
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

      {/* Time Budget Input Bar */}
      <GlassCard elevated className="p-5 sm:p-6">
        <form onSubmit={handleGenerate} className="grid gap-4 sm:grid-cols-12 items-end">
          <div className="sm:col-span-4">
            <label
              htmlFor="days-input"
              className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
            >
              Days until exam
            </label>
            <GlassInput
              id="days-input"
              type="number"
              min={1}
              max={60}
              required
              value={daysAvailable}
              onChange={(e) => setDaysAvailable(e.target.value)}
            />
          </div>
          <div className="sm:col-span-4">
            <label
              htmlFor="hours-input"
              className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
            >
              Study hours per day
            </label>
            <GlassInput
              id="hours-input"
              type="number"
              min={0.5}
              max={12}
              step={0.5}
              required
              value={hoursPerDay}
              onChange={(e) => setHoursPerDay(e.target.value)}
            />
          </div>
          <div className="sm:col-span-4">
            <GlassButton
              type="submit"
              variant="primary"
              disabled={generating}
              className="w-full !min-block-size-11"
            >
              <CalendarClock className="size-4" strokeWidth={1.5} aria-hidden="true" />
              <span>{generating ? 'Recalibrating plan...' : 'Generate revision plan'}</span>
            </GlassButton>
          </div>
        </form>
        {generating && (
          <div className="mt-4">
            <GlassProgressBar label="Generating adaptive revision plan" />
          </div>
        )}
      </GlassCard>

      {revisionPlan ? (
        <div className="space-y-6">
          {/* Adaptation Banner + Live Completion Progress */}
          <div className="grid gap-4 lg:grid-cols-12">
            {revisionPlan.adaptation_note && (
              <GlassCard
                accent="brand"
                className="lg:col-span-8 p-4 sm:p-5 text-sm space-y-1"
                role="status"
              >
                <p className="font-semibold flex items-center gap-2 text-[var(--text-primary)]">
                  <CalendarClock className="size-4 text-[var(--accent-blue)]" aria-hidden="true" />
                  <span>Adaptive Plan Status</span>
                </p>
                <p className="text-[13px] text-[var(--text-secondary)] leading-relaxed">
                  {revisionPlan.adaptation_note}
                </p>
              </GlassCard>
            )}

            <GlassCard className="lg:col-span-4 p-4 sm:p-5 flex flex-col justify-center space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-[var(--text-secondary)]">
                  Revision progress
                </span>
                <span className="font-medium font-mono-meta text-[var(--accent-emerald)]">
                  {completedCount}/{totalSessions} blocks ({completionPct}%)
                </span>
              </div>
              <GlassProgressBar
                value={completionPct}
                max={100}
                label="Revision session completion"
                fillGradient="var(--accent-emerald)"
              />
            </GlassCard>
          </div>

          {/* Priority Ranking Table */}
          {revisionPlan.priority_ranking?.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-base font-medium text-[var(--text-primary)]">
                Topic priority ordering
              </h2>
              <div
                tabIndex={0}
                role="region"
                aria-labelledby="priority-table-caption"
                className="table-wrapper"
              >
                <table className="responsive-table text-sm">
                  <caption id="priority-table-caption" className="visually-hidden">
                    Syllabus topics ranked by knowledge deficit and past-paper exam weightage
                  </caption>
                  <thead>
                    <tr className="text-xs font-medium text-[var(--text-muted)]">
                      <th scope="col">Rank and topic</th>
                      <th scope="col">Gap status</th>
                      <th scope="col">Accuracy</th>
                      <th scope="col">Exam weight</th>
                      <th scope="col">Priority score</th>
                    </tr>
                  </thead>
                  <tbody>
                    {revisionPlan.priority_ranking.map((row, idx) => (
                      <tr key={row.topic_id || row.topic_title}>
                        <th scope="row" className="text-[var(--text-primary)]">
                          #{idx + 1} {row.topic_title}
                        </th>
                        <td data-label="Gap Status">
                          <span
                            className="inline-flex rounded-lg border px-2.5 py-0.5 text-xs font-semibold"
                            style={
                              row.status === 'Weak'
                                ? {
                                    background: 'var(--weak-bg)',
                                    borderColor: 'var(--weak-border)',
                                    color: 'var(--accent-rose)',
                                  }
                                : row.status === 'Medium'
                                ? {
                                    background: 'var(--medium-bg)',
                                    borderColor: 'var(--medium-border)',
                                    color: 'var(--accent-amber)',
                                  }
                                : {
                                    background: 'var(--strong-bg)',
                                    borderColor: 'var(--strong-border)',
                                    color: 'var(--accent-emerald)',
                                  }
                            }
                          >
                            {row.status}
                          </span>
                        </td>
                        <td data-label="Accuracy" className="tabular-nums text-[var(--text-secondary)]">
                          {row.accuracy_pct}%
                        </td>
                        <td data-label="Exam Weight" className="tabular-nums text-[var(--text-secondary)]">
                          {row.past_paper_frequency} Qs
                        </td>
                        <td data-label="Priority Score" className="font-bold tabular-nums text-[var(--text-primary)]">
                          {row.priority_score}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Day-by-Day Timeline Cards */}
          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-[var(--text-primary)]">
              Daily Revision Schedule
            </h2>
            <div className="grid gap-4 md:grid-cols-2">
              {(revisionPlan.schedule || []).map((dayObj) => (
                <GlassCard as="article" key={dayObj.day} interactive className="p-5 space-y-4">
                  <div className="flex items-center justify-between gap-3 pb-3 border-b border-[var(--glass-border)]">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="size-9 rounded-lg grid place-items-center text-xs font-medium shrink-0 border border-[var(--brand-border)] text-[var(--accent-blue)] font-mono-meta"
                        style={{ background: 'var(--brand-bg)' }}
                      >
                        D{dayObj.day}
                      </div>
                      <div className="min-w-0">
                        <span className="text-xs font-mono-meta text-[var(--text-muted)] block">
                          Day {dayObj.day} milestone
                        </span>
                        <h3 className="font-medium text-sm text-[var(--text-primary)] truncate">
                          {dayObj.theme}
                        </h3>
                      </div>
                    </div>
                    <span className="glass-subtle inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-mono-meta text-[var(--text-secondary)] shrink-0">
                      <Clock className="size-3.5 text-[var(--text-muted)]" strokeWidth={1.5} aria-hidden="true" />
                      <span>{dayObj.total_hours}h</span>
                    </span>
                  </div>

                  <ul className="space-y-3">
                    {(dayObj.sessions || []).map((sess, sIdx) => {
                      const isChecked = Boolean(completedSessions[`${dayObj.day}_${sIdx}`]);
                      return (
                        <li
                          key={sIdx}
                          className="glass-subtle p-3.5 space-y-2 text-sm transition-opacity"
                          style={isChecked ? { opacity: 0.7 } : undefined}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <label className="flex items-start gap-2.5 cursor-pointer font-semibold text-[var(--text-primary)]">
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => toggleSessionDone(dayObj.day, sIdx)}
                                className="mt-1"
                              />
                              <span className={isChecked ? 'line-through text-[var(--text-muted)]' : ''}>
                                {sess.topic_title}
                              </span>
                            </label>
                            <span className="text-xs font-semibold text-[var(--accent-blue)] tabular-nums shrink-0 inline-flex items-center gap-1">
                              {isChecked && (
                                <CheckCircle2
                                  className="size-3.5 text-[var(--accent-emerald)]"
                                  aria-hidden="true"
                                />
                              )}
                              <span>{sess.duration_minutes} min</span>
                            </span>
                          </div>

                          <p className="text-xs text-[var(--text-secondary)] prose-measure pl-6 leading-relaxed">
                            {sess.action_task}
                          </p>

                          <div className="flex flex-wrap items-center justify-between gap-2 pl-6 pt-1">
                            <div className="flex flex-wrap gap-1.5">
                              {(sess.citations || []).map((cite) => (
                                <span
                                  key={cite}
                                  className="inline-flex items-center gap-1.5 rounded-md border border-[var(--glass-border)] bg-[var(--glass-subtle)] px-2 py-0.5 text-xs font-mono-meta text-[var(--text-secondary)]"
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
                            {!sess.topic_title.toLowerCase().includes('checkpoint') && (
                              <button
                                type="button"
                                onClick={() => onAskTopic({ title: sess.topic_title })}
                                className="text-xs font-semibold text-[var(--accent-blue)] hover:underline inline-flex items-center gap-1 cursor-pointer"
                              >
                                <MessageSquareText className="size-3" aria-hidden="true" />
                                <span>Explain</span>
                              </button>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </GlassCard>
              ))}
            </div>
          </section>
        </div>
      ) : (
        <GlassEmptyState
          icon={CalendarClock}
          title="No revision schedule generated yet"
          description="Enter your available study days and daily hours above to create a prioritized schedule based on your Gap Report."
        />
      )}
    </div>
  );
}
