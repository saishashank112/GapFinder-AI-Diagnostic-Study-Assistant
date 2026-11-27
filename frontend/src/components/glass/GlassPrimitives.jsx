import React from 'react';

const ACCENT_STYLES = {
  none: {},
  brand: { background: 'var(--brand-bg)', borderColor: 'var(--brand-border)' },
  weak: { background: 'var(--weak-bg)', borderColor: 'var(--weak-border)' },
  medium: { background: 'var(--medium-bg)', borderColor: 'var(--medium-border)' },
  strong: { background: 'var(--strong-bg)', borderColor: 'var(--strong-border)' },
};

export function GlassCard({
  children,
  className = '',
  elevated = false,
  interactive = false,
  accent = 'none',
  as: Component = 'div',
  style = {},
  ...props
}) {
  const baseClass = elevated ? 'glass-card-elevated' : 'glass-card';
  const hoverClass = interactive ? 'glass-interactive' : '';
  return (
    <Component
      className={`${baseClass} ${hoverClass} ${className}`.trim()}
      style={{ ...ACCENT_STYLES[accent], ...style }}
      {...props}
    >
      {children}
    </Component>
  );
}

export function GlassPanel({
  children,
  className = '',
  as: Component = 'section',
  ...props
}) {
  return (
    <Component className={`glass-card-elevated ${className}`.trim()} {...props}>
      {children}
    </Component>
  );
}

export function GlassButton({
  children,
  variant = 'secondary',
  className = '',
  type = 'button',
  ...props
}) {
  const variantClass =
    variant === 'primary'
      ? 'glass-btn-primary'
      : variant === 'danger'
      ? 'glass-btn-danger'
      : 'glass-btn-secondary';

  return (
    <button
      type={type}
      className={`glass-btn ${variantClass} ${className}`.trim()}
      {...props}
    >
      {children}
    </button>
  );
}

export function GlassInput({ className = '', as = 'input', ...props }) {
  if (as === 'textarea') {
    return <textarea className={`glass-input ${className}`.trim()} {...props} />;
  }
  if (as === 'select') {
    return <select className={`glass-input ${className}`.trim()} {...props} />;
  }
  return <input className={`glass-input ${className}`.trim()} {...props} />;
}

export function GlassMetricCard({
  title,
  value,
  subtitle,
  icon: Icon,
  accent = 'none',
  accentColor = 'var(--text-muted)',
  rightSlot = null,
}) {
  return (
    <GlassCard accent={accent} className="p-5 flex items-center justify-between gap-4">
      <div className="min-w-0 space-y-1.5">
        <p className="text-xs font-medium text-[var(--text-secondary)] flex items-center gap-2">
          {Icon && (
            <Icon
              className="size-4 shrink-0"
              strokeWidth={1.5}
              style={{ color: accentColor }}
              aria-hidden="true"
            />
          )}
          <span className="truncate">{title}</span>
        </p>
        <p className="text-[28px] font-medium leading-none tracking-tight font-mono-meta text-[var(--text-primary)]">
          {value}
        </p>
        {subtitle && (
          <p className="text-xs text-[var(--text-muted)] truncate">{subtitle}</p>
        )}
      </div>
      {rightSlot}
    </GlassCard>
  );
}

export function TriageStatusDot({ status = 'brand' }) {
  const color =
    status === 'Weak' || status === 'weak'
      ? 'var(--accent-rose)'
      : status === 'Medium' || status === 'medium'
      ? 'var(--accent-amber)'
      : status === 'Strong' || status === 'strong'
      ? 'var(--accent-emerald)'
      : 'var(--accent-blue)';
  return (
    <span
      aria-hidden="true"
      className="inline-block size-1.5 rounded-full shrink-0"
      style={{ backgroundColor: color }}
    />
  );
}

export function GlassEmptyState({
  icon: Icon,
  title,
  description,
  actionLabel,
  onAction,
}) {
  return (
    <GlassCard className="p-8 sm:p-10 text-center flex flex-col items-center justify-center gap-3">
      {Icon && (
        <div className="size-10 rounded-xl grid place-items-center border border-[var(--glass-border-strong)] bg-[var(--glass-subtle)]">
          <Icon className="size-4 text-[var(--accent-blue)]" strokeWidth={1.5} aria-hidden="true" />
        </div>
      )}
      <div className="space-y-1 max-w-md">
        <h2 className="text-base font-medium text-[var(--text-primary)]">{title}</h2>
        <p className="text-sm text-[var(--text-secondary)]">{description}</p>
      </div>
      {actionLabel && onAction && (
        <GlassButton variant="primary" onClick={onAction} className="mt-2">
          {actionLabel}
        </GlassButton>
      )}
    </GlassCard>
  );
}

export function GlassSkeleton({ className = 'h-24 w-full' }) {
  return <div className={`glass-skeleton ${className}`} aria-hidden="true" />;
}
