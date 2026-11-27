import React, { useEffect, useState } from 'react';
import { Stethoscope } from 'lucide-react';
import { GlassButton } from '../../components/glass';

const NAV_LINKS = [
  { id: 'home', label: 'Home' },
  { id: 'features', label: 'Features' },
  { id: 'how-it-works', label: 'How it works' },
  { id: 'why-gapfinder', label: 'Why GapFinder' },
  { id: 'faq', label: 'FAQ' },
];

export default function LandingNavbar({
  isAuthenticated,
  onSignIn,
  onGetStarted,
  onOpenDashboard,
}) {
  const [activeId, setActiveId] = useState('home');

  useEffect(() => {
    const sections = NAV_LINKS.map((l) => document.getElementById(l.id)).filter(Boolean);
    if (!sections.length) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setActiveId(entry.target.id);
          }
        }
      },
      { rootMargin: '-40% 0px -50% 0px', threshold: 0 }
    );
    sections.forEach((sec) => observer.observe(sec));
    return () => observer.disconnect();
  }, []);

  const handleNavClick = (id) => {
    setActiveId(id);
  };

  return (
    <header className="sticky top-0 z-40 px-4 pt-4 sm:px-6">
      <div className="mx-auto max-w-7xl glass-nav rounded-2xl px-4 py-2.5 sm:px-6 flex items-center justify-between gap-4">
        {/* Flat Smoked-Graphite Logo */}
        <a
          href="#home"
          className="flex items-center gap-2.5 text-left rounded-lg focus-visible:outline-2"
        >
          <div className="size-8 rounded-lg grid place-items-center shrink-0 border border-[var(--glass-border-strong)] bg-[var(--bg-tertiary)]">
            <Stethoscope className="size-4 text-[var(--accent-blue)]" strokeWidth={1.5} aria-hidden="true" />
          </div>
          <span className="font-medium text-base tracking-tight text-[var(--text-primary)]">
            GapFinder AI
          </span>
        </a>

        {/* Scrollspy Links */}
        <nav
          aria-label="Primary landing sections"
          className="landing-scrollspy hidden md:flex items-center gap-1"
        >
          {NAV_LINKS.map((item) => {
            const isCurrent = activeId === item.id;
            return (
              <a
                key={item.id}
                href={`#${item.id}`}
                aria-current={isCurrent ? 'true' : 'false'}
                onClick={() => handleNavClick(item.id)}
                className={`px-3 py-1.5 rounded-lg text-[13px] font-medium border transition-colors ${
                  isCurrent
                    ? 'target-current text-[var(--text-primary)] border-[var(--glass-border-strong)]'
                    : 'text-[var(--text-secondary)] border-transparent hover:text-[var(--text-primary)] hover:bg-[rgba(255,255,255,0.04)]'
                }`}
              >
                {item.label}
              </a>
            );
          })}
        </nav>

        {/* Quiet Sign In link + Single Primary Button */}
        <div className="flex items-center gap-3">
          {isAuthenticated ? (
            <GlassButton variant="primary" onClick={onOpenDashboard} className="!min-block-size-9 !py-1.5 !px-4 !text-[13px]">
              Open workspace
            </GlassButton>
          ) : (
            <>
              <button
                type="button"
                onClick={onSignIn}
                className="text-[13px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] px-2 py-1.5 rounded-lg transition-colors cursor-pointer"
              >
                Sign in
              </button>
              <GlassButton
                variant="primary"
                onClick={onGetStarted}
                className="!min-block-size-9 !py-1.5 !px-4 !text-[13px]"
              >
                Start free
              </GlassButton>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
