import React, { useId, useState } from 'react';
import {
  ArrowUpRight,
  Award,
  BarChart3,
  BookOpenCheck,
  CalendarCheck2,
  TrendingUp,
} from 'lucide-react';
import {
  GlassButton,
  GlassCard,
  GlassEmptyState,
  GlassMetricCard,
  GlassProgressBar,
  GlassProgressRing,
} from '../components/glass';

function buildSmoothPath(points) {
  if (!points.length) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  let d = `M ${points[0].x} ${points[0].y}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i];
    const p1 = points[i + 1];
    const cx = (p0.x + p1.x) / 2;
    d += ` C ${cx} ${p0.y}, ${cx} ${p1.y}, ${p1.x} ${p1.y}`;
  }
  return d;
}

export default function Dashboard({ dashboard, onNavigate }) {
  const timeline = dashboard?.attempt_timeline || [];
  const topicProgress = dashboard?.topic_progress || [];
  const readiness = dashboard?.overall_readiness_pct ?? 0;
  const counts = dashboard?.summary_counts || { Weak: 0, Medium: 0, Strong: 0 };
  const [hoveredPointIdx, setHoveredPointIdx] = useState(null);
  const gradId = useId();
  const areaGradId = useId();

  const chartWidth = 600;
  const chartHeight = 220;
  const padX = 48;
  const padY = 26;
  const plotW = chartWidth - padX * 2;
  const plotH = chartHeight - padY * 2;

  const points = timeline.map((pt, idx) => {
    const x =
      timeline.length === 1
        ? padX + plotW / 2
        : padX + (idx / (timeline.length - 1)) * plotW;
    const y = padY + (1 - pt.score_pct / 100) * plotH;
    return { ...pt, x, y };
  });

  const smoothLine = buildSmoothPath(points);
  const smoothArea =
    points.length > 0
      ? `${smoothLine} L ${points[points.length - 1].x} ${padY + plotH} L ${points[0].x} ${
          padY + plotH
        } Z`
      : '';

  const latestAttempt = timeline.length ? timeline[timeline.length - 1] : null;
  const avgQuizScore = timeline.length
    ? Math.round(timeline.reduce((s, a) => s + a.score_pct, 0) / timeline.length)
    : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-[28px] sm:text-[32px] font-medium text-[var(--text-primary)] tracking-[-0.02em]">
            Progress &amp; Mastery Analytics
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Track attempt-over-attempt accuracy, mastered topics, and learning consistency
          </p>
        </div>
        <GlassButton variant="primary" onClick={() => onNavigate('quiz')} className="shrink-0">
          <TrendingUp className="size-4" strokeWidth={1.5} aria-hidden="true" />
          <span>Take follow-up re-test</span>
        </GlassButton>
      </div>

      {/* Stat Cards Row: Uniform Smoked-Graphite Surfaces with One Key Ring */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <GlassMetricCard
          title="Overall readiness"
          value={`${readiness}%`}
          subtitle={`${counts.Weak} weak · ${counts.Medium} medium`}
          accent="none"
          rightSlot={
            <GlassProgressRing
              value={readiness}
              label="Overall readiness score"
              size={60}
              thickness={6}
              colorVar={readiness >= 80 ? 'var(--accent-emerald)' : 'var(--accent-blue)'}
            />
          }
        />

        <GlassMetricCard
          title="Latest quiz score"
          value={latestAttempt ? `${latestAttempt.score_pct}%` : '—'}
          subtitle={
            timeline.length
              ? `${timeline.length} quiz(zes) · Avg ${avgQuizScore}%`
              : 'No completed quizzes yet'
          }
          icon={Award}
          accent="none"
          accentColor="var(--text-muted)"
        />

        <GlassMetricCard
          title="Topics mastered"
          value={`${counts.Strong}/${dashboard?.topics_count || 0}`}
          subtitle={
            dashboard?.topics_count
              ? `${Math.round((counts.Strong / dashboard.topics_count) * 100)}% curriculum strong`
              : 'Upload materials to track'
          }
          icon={BookOpenCheck}
          accent="none"
          accentColor="var(--text-muted)"
        />

        <GlassMetricCard
          title="Indexed materials"
          value={`${dashboard?.documents_count || 0} docs`}
          subtitle={
            dashboard?.has_revision_plan
              ? `${dashboard.revision_plan_summary?.days_available || 0}-day schedule active`
              : 'No revision plan yet'
          }
          icon={CalendarCheck2}
          accent="none"
          accentColor="var(--text-muted)"
        />
      </section>

      {/* Main Focal Moment: Score Trajectory Chart & History */}
      <GlassCard elevated className="p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-medium text-[var(--text-primary)]">
              Attempt-over-Attempt Score Trajectory
            </h2>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              Accuracy progression across baseline diagnostics and targeted weak-spot re-tests
            </p>
          </div>
          {hoveredPointIdx !== null && points[hoveredPointIdx] && (
            <div className="glass-subtle px-3 py-1.5 text-xs font-mono-meta text-[var(--text-primary)]">
              Attempt #{points[hoveredPointIdx].attempt_number}:{' '}
              <span className="text-[var(--accent-blue)]">
                {points[hoveredPointIdx].score_pct}%
              </span>{' '}
              ({points[hoveredPointIdx].correct_count}/{points[hoveredPointIdx].total_questions})
            </div>
          )}
        </div>

        {timeline.length === 0 ? (
          <GlassEmptyState
            icon={BarChart3}
            title="No quiz progression data yet"
            description="Complete your first diagnostic quiz to visualize your accuracy trajectory across attempts"
            actionLabel="Start diagnostic quiz"
            onAction={() => onNavigate('quiz')}
          />
        ) : (
          <div className="space-y-5">
            <figure className="glass-subtle p-4 sm:p-5">
              <svg
                role="img"
                aria-label="Smooth area line chart of quiz scores across attempts"
                viewBox={`0 0 ${chartWidth} ${chartHeight}`}
                className="w-full max-w-4xl h-auto block"
              >
                <defs>
                  <linearGradient id={areaGradId} x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" stopColor="var(--accent-blue)" stopOpacity="0.18" />
                    <stop offset="100%" stopColor="var(--accent-blue)" stopOpacity="0.0" />
                  </linearGradient>
                </defs>

                {[0, 25, 50, 75, 100].map((pct) => {
                  const y = padY + (1 - pct / 100) * plotH;
                  return (
                    <g key={pct}>
                      <line
                        x1={padX}
                        y1={y}
                        x2={chartWidth - padX}
                        y2={y}
                        stroke="currentColor"
                        strokeOpacity="0.08"
                      />
                      <text
                        x={padX - 10}
                        y={y + 4}
                        textAnchor="end"
                        fontSize="11"
                        fontFamily="Geist Mono, ui-monospace, monospace"
                        fill="var(--text-muted)"
                      >
                        {pct}%
                      </text>
                    </g>
                  );
                })}

                {points.length > 1 && (
                  <>
                    <path d={smoothArea} fill={`url(#${areaGradId})`} />
                    <path
                      d={smoothLine}
                      fill="none"
                      stroke="var(--accent-blue)"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                    />
                  </>
                )}

                {points.map((pt, idx) => (
                  <g
                    key={pt.attempt_id}
                    tabIndex={0}
                    role="button"
                    aria-label={`Attempt ${pt.attempt_number}: ${pt.score_pct}%`}
                    onMouseEnter={() => setHoveredPointIdx(idx)}
                    onMouseLeave={() => setHoveredPointIdx(null)}
                    onFocus={() => setHoveredPointIdx(idx)}
                    onBlur={() => setHoveredPointIdx(null)}
                    className="cursor-pointer outline-none"
                  >
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={hoveredPointIdx === idx ? 6.5 : 5}
                      fill="var(--accent-blue)"
                      stroke="var(--bg-secondary)"
                      strokeWidth="2"
                    />
                    <text
                      x={pt.x}
                      y={pt.y - 12}
                      textAnchor="middle"
                      fontSize="11"
                      fontWeight="500"
                      fontFamily="Geist Mono, ui-monospace, monospace"
                      fill="var(--text-primary)"
                    >
                      {pt.score_pct}%
                    </text>
                    <text
                      x={pt.x}
                      y={chartHeight - 4}
                      textAnchor="middle"
                      fontSize="11"
                      fontFamily="Geist Mono, ui-monospace, monospace"
                      fill="var(--text-muted)"
                    >
                      Attempt {pt.attempt_number}
                    </text>
                  </g>
                ))}
              </svg>
              <figcaption className="text-xs text-[var(--text-muted)] mt-2">
                Score trajectory across completed diagnostic and re-test attempts
              </figcaption>
            </figure>

            {/* Accessible Semantic Table Alternative */}
            <div
              tabIndex={0}
              role="region"
              aria-labelledby="attempt-history-caption"
              className="table-wrapper"
            >
              <table className="responsive-table text-sm">
                <caption id="attempt-history-caption" className="visually-hidden">
                  Quiz score history table
                </caption>
                <thead>
                  <tr className="text-xs font-medium text-[var(--text-muted)]">
                    <th scope="col">Attempt</th>
                    <th scope="col">Assessment</th>
                    <th scope="col">Mode</th>
                    <th scope="col">Correct</th>
                    <th scope="col">Score</th>
                  </tr>
                </thead>
                <tbody>
                  {timeline.map((row) => (
                    <tr key={row.attempt_id}>
                      <th scope="row" className="font-mono-meta text-[var(--text-primary)]">
                        #{row.attempt_number}
                      </th>
                      <td data-label="Assessment" className="text-[var(--text-secondary)]">
                        {row.title}
                      </td>
                      <td data-label="Mode" className="text-[var(--text-muted)] font-mono-meta text-xs">
                        {row.mode}
                      </td>
                      <td data-label="Correct" className="font-mono-meta text-[var(--text-secondary)]">
                        {row.correct_count}/{row.total_questions}
                      </td>
                      <td data-label="Score" className="font-medium font-mono-meta text-[var(--accent-blue)]">
                        {row.score_pct}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </GlassCard>

      {/* Topic-Level Mastery Progression */}
      <GlassCard elevated className="p-5 sm:p-6 space-y-4">
        <h2 className="text-base font-medium text-[var(--text-primary)]">
          Topic-level knowledge improvement
        </h2>
        {topicProgress.length === 0 ? (
          <p className="text-sm text-[var(--text-secondary)]">
            No topics tracked yet. Upload your materials to track mastery per topic
          </p>
        ) : (
          <div className="space-y-3">
            {topicProgress.map((tp) => {
              const latest = tp.latest_pct ?? 0;
              const fillColor =
                tp.status === 'Strong'
                  ? 'var(--accent-emerald)'
                  : tp.status === 'Medium'
                  ? 'var(--accent-amber)'
                  : 'var(--accent-rose)';

              return (
                <div key={tp.topic_id} className="glass-subtle p-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium text-sm text-[var(--text-primary)]">
                      {tp.topic_title}
                    </span>
                    <div className="flex items-center gap-2 text-xs font-medium font-mono-meta">
                      {tp.attempts_count > 1 && tp.delta_pct !== 0 && (
                        <span
                          className="inline-flex items-center gap-0.5 rounded-md border px-2 py-0.5"
                          style={
                            tp.delta_pct > 0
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
                          }
                        >
                          <ArrowUpRight className="size-3.5" strokeWidth={1.5} aria-hidden="true" />
                          <span>
                            {tp.delta_pct > 0 ? `+${tp.delta_pct}%` : `${tp.delta_pct}%`}
                          </span>
                        </span>
                      )}
                      <span className="text-[var(--text-secondary)]">
                        {tp.first_pct !== null
                          ? tp.attempts_count > 1
                            ? `Attempt 1: ${tp.first_pct}% → Latest: ${tp.latest_pct}%`
                            : `Latest: ${tp.latest_pct}%`
                          : 'Not yet tested'}
                      </span>
                    </div>
                  </div>
                  <GlassProgressBar
                    value={latest}
                    max={100}
                    label={`${tp.topic_title} latest mastery ${latest}%`}
                    fillGradient={fillColor}
                  />
                </div>
              );
            })}
          </div>
        )}
      </GlassCard>
    </div>
  );
}
