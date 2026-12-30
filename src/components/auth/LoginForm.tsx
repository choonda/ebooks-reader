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
  const [magicLinkSent, setMagicLinkSent] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(() => {
    if (initialError === 'forbidden') return t('auth.errorForbidden');
    if (initialError === 'unconfigured') return t('auth.errorUnconfigured');
    if (initialError === 'auth_failed' || initialError === 'missing_code') {
      return t('auth.errorAuthFailed');
    }
    return null;
  });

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
                disabled={isSubmitting || !readiness.supabase}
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

          <CardFooter className="justify-center border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/50 py-3.5">
            <p className="inline-flex items-center gap-1.5 text-[11px] text-[var(--ink-secondary)]">
              <ShieldCheck className="size-3.5 text-[var(--accent-primary)]" />
              <span>{t('auth.securityNote')}</span>
            </p>
          </CardFooter>
        </Card>
      </main>
    </div>
  );
}
