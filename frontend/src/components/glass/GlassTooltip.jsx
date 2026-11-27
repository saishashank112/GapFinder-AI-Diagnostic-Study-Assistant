import React, { useEffect, useId, useRef, useState } from 'react';
import { HelpCircle } from 'lucide-react';

let registeredPopoverFallback = false;

export function GlassTooltip({ label = 'More information', text }) {
  const popId = useId();
  const popRef = useRef(null);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    if (registeredPopoverFallback || typeof document === 'undefined') return;
    registeredPopoverFallback = true;
    const probe = document.createElement('div');
    probe.popover = 'hint';
    if (probe.popover !== 'hint') {
      document.addEventListener(
        'beforetoggle',
        ({ target, newState }) => {
          const isToggletip =
            target?.getAttribute?.('popover') === 'hint' &&
            document.querySelector(`[popovertarget="${CSS.escape(target.id)}"]`);
          if (newState === 'open' && isToggletip) {
            target.popover = 'auto';
          }
        },
        true
      );
    }
  }, []);

  useEffect(() => {
    const el = popRef.current;
    if (!el) return;
    const onToggle = (e) => {
      setExpanded(e.newState === 'open');
    };
    el.addEventListener('toggle', onToggle);
    return () => el.removeEventListener('toggle', onToggle);
  }, []);

  return (
    <span className="inline-flex items-center relative">
      <button
        type="button"
        popovertarget={popId}
        popovertargetaction="show"
        aria-label={label}
        aria-expanded={expanded}
        className="inline-flex items-center justify-center rounded-full p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
      >
        <HelpCircle className="size-3.5" aria-hidden="true" />
      </button>
      <div
        ref={popRef}
        id={popId}
        popover="hint"
        role="tooltip"
        className="glass-tooltip-popover"
      >
        {text}
      </div>
    </span>
  );
}
