import React from 'react';
import {
  BookOpen,
  Cpu,
  LogOut,
  Settings,
  Stethoscope,
} from 'lucide-react';
import { GlassButton } from './GlassPrimitives';

export function GlassNavigation({
  user,
  ragStatus,
  tabs,
  activeTab,
  onSelectTab,
  chatOpen,
  onToggleChat,
  onOpenRagModal,
  onOpenSettings,
  onLogout,
  onGoHome,
}) {
  return (
    <header className="sticky top-0 z-30 px-3 pt-3 sm:px-6">
      <div className="mx-auto max-w-[1440px] glass-nav rounded-2xl px-3.5 py-2.5 sm:px-5 flex flex-wrap items-center justify-between gap-3">
        {/* Brand Presentation — clicking redirects to home */}
        <button
          type="button"
          onClick={() => (onGoHome ? onGoHome() : onSelectTab('upload'))}
          aria-label="Go to GapFinder AI home"
          className="flex items-center gap-3 min-w-0 text-left rounded-lg p-1 -m-1 hover:bg-[rgba(255,255,255,0.04)] transition-colors cursor-pointer"
        >
          <div className="size-8 rounded-lg grid place-items-center shrink-0 border border-[var(--glass-border-strong)] bg-[var(--bg-tertiary)]">
            <Stethoscope className="size-4 text-[var(--accent-blue)]" strokeWidth={1.5} aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-medium text-[15px] tracking-tight text-[var(--text-primary)]">
                GapFinder AI
              </span>
              <span className="hidden md:inline-flex items-center gap-1.5 rounded-md border border-[var(--glass-border)] bg-[var(--glass-subtle)] px-2 py-0.5 text-[11px] font-mono-meta text-[var(--text-secondary)]">
                <span className="size-1.5 rounded-full bg-[var(--accent-emerald)]" aria-hidden="true" />
                {ragStatus?.gemini_configured ? 'Gemini 4 Hydrogen' : 'Grounded RAG'}
              </span>
            </div>
            <span className="text-xs text-[var(--text-muted)] block truncate">
              {user.name}
            </span>
          </div>
        </button>

        {/* Workflow Navigation */}
        <nav
          aria-label="Diagnostic workflow"
          className="order-3 xl:order-2 w-full xl:w-auto flex items-center gap-1 overflow-x-auto pb-0.5 xl:pb-0"
        >
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                onClick={() => onSelectTab(tab.id)}
                className={`glass-btn !min-block-size-8 !py-1.5 !px-3 shrink-0 text-[13px] font-medium whitespace-nowrap ${
                  isActive
                    ? 'text-[var(--text-primary)] border border-[var(--glass-border-strong)] bg-[rgba(255,255,255,0.08)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[rgba(255,255,255,0.04)] border border-transparent'
                }`}
                style={
                  isActive
                    ? { boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.1)' }
                    : undefined
                }
              >
                <Icon
                  className="size-4 shrink-0"
                  strokeWidth={1.5}
                  style={{ color: isActive ? 'var(--accent-blue)' : 'var(--text-muted)' }}
                  aria-hidden="true"
                />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Utility Actions */}
        <div className="order-2 xl:order-3 flex items-center gap-2 shrink-0">
          <GlassButton
            variant={chatOpen ? 'primary' : 'secondary'}
            aria-expanded={chatOpen}
            onClick={onToggleChat}
            className="!min-block-size-8 !py-1.5 !px-3 !text-[13px]"
          >
            <BookOpen className="size-4" strokeWidth={1.5} aria-hidden="true" />
            <span>Explain Topic</span>
          </GlassButton>

          <GlassButton
            variant="secondary"
            onClick={onOpenRagModal}
            aria-label="Inspect RAG Retrieval and Generation Separation"
            className="!min-block-size-8 !py-1.5 !px-3 !text-[13px]"
          >
            <Cpu className="size-4 text-[var(--text-secondary)]" strokeWidth={1.5} aria-hidden="true" />
            <span className="hidden lg:inline">RAG Architecture</span>
          </GlassButton>

          <GlassButton
            variant="secondary"
            onClick={onOpenSettings}
            aria-label="Settings and Theme"
            className="!min-block-size-8 !min-inline-size-8 !p-2"
          >
            <Settings className="size-4 text-[var(--text-secondary)]" strokeWidth={1.5} aria-hidden="true" />
          </GlassButton>

          <GlassButton
            variant="danger"
            onClick={onLogout}
            aria-label="Sign out"
            className="!min-block-size-8 !min-inline-size-8 !p-2"
          >
            <LogOut className="size-4" strokeWidth={1.5} aria-hidden="true" />
          </GlassButton>
        </div>
      </div>
    </header>
  );
}
