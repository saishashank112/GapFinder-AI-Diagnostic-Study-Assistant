import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Eye,
  EyeOff,
  Layers,
  ShieldCheck,
  Stethoscope,
} from 'lucide-react';
import { api } from '../api';
import { GlassButton, GlassCard, GlassInput, TriageStatusDot } from '../components/glass';
import { attachAccessibleFormSync } from '../utils/formAria';

export default function Login({
  initialMode = 'login',
  onAuthSuccess,
  onBackToHome,
}) {
  const [mode, setMode] = useState(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const formRef = useRef(null);

  useEffect(() => {
    setMode(initialMode);
    setErrorMsg('');
  }, [initialMode]);

  useEffect(() => {
    const cleanup = attachAccessibleFormSync(formRef.current);
    return cleanup;
  }, [mode]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    const formEl = e.currentTarget;
    if (mode === 'register' && name.trim().length === 0) {
      setErrorMsg('Please enter your full name.');
      formEl.querySelector('#register-name')?.focus();
      return;
    }
    if (!formEl.checkValidity()) {
      const firstInvalid = formEl.querySelector(':invalid');
      if (firstInvalid?.id === 'login-password' && mode === 'register') {
        setErrorMsg('Password must be at least 6 characters.');
      } else if (firstInvalid?.id === 'login-email') {
        setErrorMsg('Please enter a valid email address.');
      } else {
        setErrorMsg('Please complete all required fields.');
      }
      firstInvalid?.focus();
      return;
    }
    if (mode === 'register' && password.length < 6) {
      setErrorMsg('Password must be at least 6 characters.');
      formEl.querySelector('#login-password')?.focus();
      return;
    }

    setLoading(true);
    try {
      const data =
        mode === 'login'
          ? await api.login(email, password)
          : await api.register(name, email, password);
      onAuthSuccess(data.access_token, data.user);
    } catch (err) {
      setErrorMsg(err.message || 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleDemoLogin = async () => {
    setErrorMsg('');
    setEmail('student@demo.com');
    setPassword('demo123');
    setMode('login');
    setLoading(true);
    try {
      const data = await api.login('student@demo.com', 'demo123');
      onAuthSuccess(data.access_token, data.user);
    } catch (err) {
      setErrorMsg(err.message || 'Demo login failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="ambient-canvas min-h-dvh flex flex-col justify-center px-4 py-12 sm:px-8">
      <a href="#login-main" className="skip-link visually-hidden">
        Skip to sign in form
      </a>

      <main
        id="login-main"
        className="mx-auto w-full max-w-5xl grid gap-10 lg:grid-cols-12 items-center animate-view-enter"
      >
        {/* Editorial Product Overview */}
        <section className="lg:col-span-6 space-y-6">
          {onBackToHome && (
            <button
              type="button"
              onClick={onBackToHome}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
            >
              <ArrowLeft className="size-4" strokeWidth={1.5} aria-hidden="true" />
              <span>Back to GapFinder AI home</span>
            </button>
          )}

          <div className="space-y-3">
            <p className="inline-flex items-center gap-2 text-xs font-mono-meta text-[var(--text-secondary)]">
              <TriageStatusDot status="brand" />
              <span>Diagnostic study engine · Grounded RAG</span>
            </p>

            <h1 className="text-3xl sm:text-4xl font-medium tracking-[-0.02em] text-[var(--text-primary)] leading-[1.12]">
              Find what you don&apos;t know before the exam finds it
            </h1>

            <p className="prose-measure text-[15px] text-[var(--text-secondary)] leading-relaxed">
              GapFinder AI ingests your syllabus, textbook chapters, and past papers, maps
              exam weightage, diagnoses knowledge gaps through cited quizzes, and builds an
              adaptive study schedule that evolves as you master topics.
            </p>
          </div>

          <div className="grid gap-3 pt-1">
            <GlassCard className="p-4 flex items-start gap-3">
              <div className="size-8 rounded-lg grid place-items-center shrink-0 border border-[var(--glass-border-strong)] bg-[var(--glass-subtle)]">
                <Stethoscope className="size-4 text-[var(--accent-blue)]" strokeWidth={1.5} aria-hidden="true" />
              </div>
              <div className="text-sm">
                <p className="font-medium text-[var(--text-primary)]">Closed-loop diagnosis</p>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  Upload PDFs → Topic Map → Cited Quiz → Gap Report → Adaptive Plan → Re-Test
                </p>
              </div>
            </GlassCard>

            <GlassCard className="p-4 flex items-start gap-3">
              <div className="size-8 rounded-lg grid place-items-center shrink-0 border border-[var(--glass-border-strong)] bg-[var(--glass-subtle)]">
                <ShieldCheck className="size-4 text-[var(--accent-blue)]" strokeWidth={1.5} aria-hidden="true" />
              </div>
              <div className="text-sm">
                <p className="font-medium text-[var(--text-primary)]">Strict two-stage RAG</p>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  Stage A retrieves verbatim passages from your PDFs; Stage B generates only from verified citations
                </p>
              </div>
            </GlassCard>

            <GlassCard className="p-4 flex items-start gap-3">
              <div className="size-8 rounded-lg grid place-items-center shrink-0 border border-[var(--glass-border-strong)] bg-[var(--glass-subtle)]">
                <Layers className="size-4 text-[var(--accent-blue)]" strokeWidth={1.5} aria-hidden="true" />
              </div>
              <div className="text-sm">
                <p className="font-medium text-[var(--text-primary)]">PDF layout and weightage extraction</p>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  Detects headings, sections, and past-paper topic frequency from uploaded files
                </p>
              </div>
            </GlassCard>
          </div>
        </section>

        {/* Glass Sign-In / Register Card */}
        <section className="lg:col-span-6">
          <GlassCard elevated className="p-6 sm:p-8 space-y-6">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xl font-medium text-[var(--text-primary)]">
                {mode === 'login' ? 'Student sign in' : 'Create student account'}
              </h2>
              <button
                type="button"
                onClick={() => {
                  setMode(mode === 'login' ? 'register' : 'login');
                  setErrorMsg('');
                }}
                className="text-xs font-medium text-[var(--accent-blue)] hover:underline px-2 py-1 cursor-pointer"
              >
                {mode === 'login' ? 'Create an account' : 'Back to sign in'}
              </button>
            </div>

            {/* Demo Access Strip */}
            <div className="glass-subtle p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs space-y-1">
                <p className="font-medium text-[var(--text-primary)]">Demo student account</p>
                <p className="font-mono-meta text-[var(--text-secondary)]">
                  student@demo.com / demo123
                </p>
              </div>
              <GlassButton
                variant="secondary"
                onClick={handleDemoLogin}
                disabled={loading}
                className="shrink-0 !min-block-size-8 !py-1.5 !px-3.5 !text-xs"
              >
                Demo login
              </GlassButton>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="rounded-lg border px-4 py-3 text-sm font-medium text-[var(--accent-rose)] flex items-center gap-2"
                style={{ background: 'var(--weak-bg)', borderColor: 'var(--weak-border)' }}
              >
                <AlertCircle className="size-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
                <span>{errorMsg}</span>
              </div>
            )}

            <form ref={formRef} onSubmit={handleSubmit} className="space-y-4" noValidate>
              {mode === 'register' && (
                <div>
                  <label
                    htmlFor="register-name"
                    className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5"
                  >
                    Full Name <span aria-hidden="true">*</span>
                  </label>
                  <GlassInput
                    id="register-name"
                    name="name"
                    type="text"
                    autoComplete="name"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    data-error="name-error"
                  />
                  <div id="name-error" className="error-msg">
                    Please enter your full name
                  </div>
                </div>
              )}

              <div>
                <label
                  htmlFor="login-email"
                  className="block text-xs font-medium text-[var(--text-secondary)] mb-1"
                >
                  Email address <span aria-hidden="true">*</span>
                </label>
                <span id="email-hint" className="block text-xs font-mono-meta text-[var(--text-muted)] mb-1.5">
                  student@demo.com
                </span>
                <GlassInput
                  id="login-email"
                  name="email"
                  type="email"
                  autoComplete="username"
                  spellCheck={false}
                  autoCapitalize="none"
                  enterKeyHint="next"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  aria-describedby="email-hint"
                  data-error="email-error"
                />
                <div id="email-error" className="error-msg">
                  Enter a valid email address such as student@demo.com
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label
                    htmlFor="login-password"
                    className="block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Password <span aria-hidden="true">*</span>
                  </label>
                  <button
                    type="button"
                    aria-pressed={showPassword}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] px-2 py-0.5 cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="size-4" strokeWidth={1.5} aria-hidden="true" />
                    ) : (
                      <Eye className="size-4" strokeWidth={1.5} aria-hidden="true" />
                    )}
                    <span>{showPassword ? 'Hide' : 'Show'}</span>
                  </button>
                </div>
                {mode === 'register' && (
                  <span
                    id="password-hint"
                    className="block text-xs text-[var(--text-muted)] mb-1.5"
                  >
                    Minimum 6 characters
                  </span>
                )}
                <GlassInput
                  id="login-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  enterKeyHint="done"
                  minLength={mode === 'register' ? 6 : 1}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  aria-describedby={mode === 'register' ? 'password-hint' : undefined}
                  data-error="password-error"
                />
                <div id="password-error" className="error-msg">
                  {mode === 'register'
                    ? 'Password must be at least 6 characters'
                    : 'Please enter your password'}
                </div>
              </div>

              <GlassButton
                type="submit"
                variant="primary"
                disabled={loading}
                className="w-full !py-3 mt-2"
              >
                {loading
                  ? 'Signing in...'
                  : mode === 'login'
                  ? 'Sign In'
                  : 'Create Student Account'}
              </GlassButton>
            </form>
          </GlassCard>
        </section>
      </main>
    </div>
  );
}
