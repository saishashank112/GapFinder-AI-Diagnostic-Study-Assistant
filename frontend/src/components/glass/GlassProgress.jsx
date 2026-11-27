import React, { useEffect, useRef } from 'react';

export function GlassProgressBar({
  value,
  max = 100,
  label = 'Progress',
  fillGradient,
  className = '',
}) {
  const isIndeterminate = value === undefined || value === null;
  return (
    <progress
      value={isIndeterminate ? undefined : value}
      max={max}
      aria-label={label}
      className={`linear-progress ${className}`.trim()}
      style={fillGradient ? { '--progress-fill': fillGradient } : undefined}
    />
  );
}

export function GlassProgressRing({
  value = 0,
  label = 'Readiness',
  colorVar = 'var(--accent-blue)',
  size = 112,
  thickness = 11,
  sublabel = '',
}) {
  const progressRef = useRef(null);
  const clamped = Math.max(0, Math.min(100, Math.round(Number(value) || 0)));

  useEffect(() => {
    const el = progressRef.current;
    if (!el) return;
    const supportsAttrNumber =
      typeof CSS !== 'undefined' && CSS.supports('width: attr(value type(<number>))');
    if (!supportsAttrNumber) {
      el.style.setProperty('--value', String(clamped));
      const observer = new MutationObserver(() => {
        el.style.setProperty('--value', el.getAttribute('value') || '0');
      });
      observer.observe(el, { attributes: true, attributeFilter: ['value'] });
      return () => observer.disconnect();
    }
  }, [clamped]);

  return (
    <div
      className="progress-ring-wrapper shrink-0"
      style={{
        '--ring-size': `${size}px`,
        '--ring-thickness': `${thickness}px`,
        '--ring-color': colorVar,
      }}
    >
      <progress
        ref={progressRef}
        value={clamped}
        max={100}
        aria-label={label}
        aria-valuetext={`${clamped}% ${sublabel}`.trim()}
        className="progress-ring"
      />
      <div className="progress-ring-content" aria-hidden="true">
        <span className="text-lg sm:text-xl font-medium leading-none font-mono-meta text-[var(--text-primary)]">
          {clamped}%
        </span>
        {sublabel && (
          <span className="text-xs font-normal text-[var(--text-secondary)] mt-1">
            {sublabel}
          </span>
        )}
      </div>
    </div>
  );
}
