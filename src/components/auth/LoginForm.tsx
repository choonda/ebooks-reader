'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, BookOpenText, KeyRound, Mail, ShieldCheck } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { LocaleToggle } from '@/components/layout/LocaleToggle';
import { SetupBanner } from '@/components/layout/SetupBanner';
import { ThemeToggle } from '@/components/layout/ThemeToggle';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { createClient } from '@/lib/supabase/client';
import { cn } from '@/lib/utils';
import type { EnvReadiness } from '@/types/domain';

interface LoginFormProps {
  readiness: EnvReadiness;
  initialError?: string;
  nextPath?: string;
}

type AuthMode = 'password' | 'magic_link';

export function LoginForm({ readiness, initialError, nextPath }: LoginFormProps) {
  const t = useTranslations();
  const router = useRouter();

  const [mode, setMode] = React.useState<AuthMode>('password');
  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = React.useState(false);
  const [magicLinkSent, setMagicLinkSent] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(() => {
    if (initialError === 'forbidden') return t('auth.errorForbidden');
    if (initialError === 'unconfigured') return t('auth.errorUnconfigured');
    if (initialError === 'auth_failed' || initialError === 'missing_code') {
      return t('auth.errorAuthFailed');
    }
    return null;
  });

  const handleGoogleSignIn = async () => {
    setErrorMessage(null);
    setMagicLinkSent(false);

    if (!readiness.supabase) {
      setErrorMessage(t('auth.errorUnconfigured'));
      return;
    }

    setIsGoogleLoading(true);
    try {
      const supabase = createClient();
      const redirectTo = `${window.location.origin}/auth/callback${
        nextPath ? `?next=${encodeURIComponent(nextPath)}` : ''
      }`;
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo },
      });

      if (error) {
        setErrorMessage(error.message || t('auth.errorAuthFailed'));
        setIsGoogleLoading(false);
      }
    } catch {
      setErrorMessage(t('auth.errorGeneric'));
      setIsGoogleLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMessage(null);
    setMagicLinkSent(false);

    if (!readiness.supabase) {
      setErrorMessage(t('auth.errorUnconfigured'));
      return;
    }

    setIsSubmitting(true);
    try {
      const supabase = createClient();

      if (mode === 'password') {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });

        if (error) {
          setErrorMessage(error.message || t('auth.errorAuthFailed'));
          return;
        }

        const destination =
          nextPath && nextPath.startsWith('/') && !nextPath.startsWith('//')
            ? nextPath
            : '/library';
        router.push(destination);
        router.refresh();
      } else {
        const redirectTo = `${window.location.origin}/auth/callback${
          nextPath ? `?next=${encodeURIComponent(nextPath)}` : ''
        }`;
        const { error } = await supabase.auth.signInWithOtp({
          email: email.trim(),
          options: { emailRedirectTo: redirectTo },
        });

        if (error) {
          setErrorMessage(error.message || t('auth.errorAuthFailed'));
          return;
        }

        setMagicLinkSent(true);
      }
    } catch {
      setErrorMessage(t('auth.errorGeneric'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col bg-[var(--bg-canvas)] px-4 py-6">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between">
        <Link href="/library" className="flex items-center gap-2.5">
          <div className="flex size-9 items-center justify-center rounded-lg bg-[var(--accent-primary)] text-[var(--accent-primary-foreground)]">
            <BookOpenText className="size-5" />
          </div>
          <span className="font-serif text-lg font-semibold tracking-tight text-[var(--ink-primary)]">
            {t('brand.name')}
          </span>
        </Link>

        <div className="flex items-center gap-2">
          <LocaleToggle />
          <ThemeToggle compact />
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-center py-8">
        <SetupBanner readiness={readiness} />

        <Card className="border-[var(--border-subtle)] bg-[var(--bg-elevated)]">
          <CardHeader className="space-y-2 pb-4">
            <CardTitle className="text-2xl">{t('auth.title')}</CardTitle>
            <CardDescription>{t('auth.subtitle')}</CardDescription>
          </CardHeader>

          <CardContent className="space-y-5">
            <Button
              type="button"
              variant="outline"
              size="lg"
              className="w-full gap-2.5"
              onClick={handleGoogleSignIn}
              disabled={isSubmitting || isGoogleLoading || !readiness.supabase}
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="size-4 shrink-0"
              >
                <path
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  fill="#4285F4"
                />
                <path
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  fill="#34A853"
                />
                <path
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                  fill="#FBBC05"
                />
                <path
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                  fill="#EA4335"
                />
              </svg>
              <span>
                {isGoogleLoading ? t('auth.submitting') : t('auth.continueWithGoogle')}
              </span>
            </Button>

            <div className="relative flex items-center gap-3">
              <div className="h-px flex-1 bg-[var(--border-subtle)]" />
              <span className="text-[11px] uppercase tracking-wider text-[var(--ink-secondary)]">
                {t('auth.orDivider')}
              </span>
              <div className="h-px flex-1 bg-[var(--border-subtle)]" />
            </div>

            {/* Auth Mode Switcher */}
            <div className="grid grid-cols-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1">
              <button
                type="button"
                onClick={() => {
                  setMode('password');
                  setErrorMessage(null);
                  setMagicLinkSent(false);
                }}
                className={cn(
                  'inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition-colors',
                  mode === 'password'
                    ? 'bg-[var(--bg-elevated)] text-[var(--ink-primary)] shadow-xs'
                    : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                )}
              >
                <KeyRound className="size-3.5" />
                <span>{t('auth.modePassword')}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('magic_link');
                  setErrorMessage(null);
                  setMagicLinkSent(false);
                }}
                className={cn(
                  'inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition-colors',
                  mode === 'magic_link'
                    ? 'bg-[var(--bg-elevated)] text-[var(--ink-primary)] shadow-xs'
                    : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                )}
              >
                <Mail className="size-3.5" />
                <span>{t('auth.modeMagicLink')}</span>
              </button>
            </div>

            {errorMessage && (
              <div
                role="alert"
                className="rounded-lg border border-[var(--badge-failed-fg)]/20 bg-[var(--badge-failed-bg)] px-3.5 py-2.5 text-xs leading-relaxed text-[var(--badge-failed-fg)]"
              >
                {errorMessage}
              </div>
            )}

            {magicLinkSent && (
              <div
                role="status"
                className="rounded-lg border border-[var(--badge-ready-fg)]/20 bg-[var(--badge-ready-bg)] px-3.5 py-2.5 text-xs leading-relaxed text-[var(--badge-ready-fg)]"
              >
                {t('auth.magicLinkSent')}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="email">{t('auth.emailLabel')}</Label>
                <Input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={t('auth.emailPlaceholder')}
                  disabled={isSubmitting}
                />
              </div>

              {mode === 'password' && (
                <div className="space-y-2">
                  <Label htmlFor="password">{t('auth.passwordLabel')}</Label>
                  <Input
                    id="password"
                    name="password"
                    type="password"
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={t('auth.passwordPlaceholder')}
                    disabled={isSubmitting}
                  />
                </div>
              )}

              <Button
                type="submit"
                size="lg"
                className="w-full"
                disabled={isSubmitting || isGoogleLoading || !readiness.supabase}
              >
                <span>
                  {isSubmitting
                    ? t('auth.submitting')
                    : mode === 'password'
                      ? t('auth.submitPassword')
                      : t('auth.submitMagicLink')}
                </span>
                <ArrowRight className="size-4" />
              </Button>
            </form>

            {!readiness.supabase && (
              <div className="pt-1 text-center">
                <Link
                  href="/library"
                  className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-primary)] hover:underline"
                >
                  <span>{t('auth.previewLibrary')}</span>
                  <ArrowRight className="size-3" />
                </Link>
              </div>
            )}
          </CardContent>

          <CardFooter className="flex-col gap-1.5 justify-center border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/50 py-3.5">
            <p className="inline-flex items-center gap-1.5 text-[11px] text-[var(--ink-secondary)]">
              <ShieldCheck className="size-3.5 text-[var(--accent-primary)]" />
              <span>{t('auth.securityNote')}</span>
            </p>
            <Link
              href="/privacy"
              className="text-[11px] text-[var(--ink-secondary)] underline-offset-2 hover:text-[var(--ink-primary)] hover:underline"
            >
              Privacy Policy · 隐私权政策
            </Link>
          </CardFooter>
        </Card>
      </main>
    </div>
  );
}
