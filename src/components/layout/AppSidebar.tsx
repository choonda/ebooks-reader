'use client';

import * as React from 'react';
import Link, { useLinkStatus } from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  BarChart3,
  BookMarked,
  BookOpenText,
  Compass,
  Highlighter,
  Loader2,
  LogIn,
  LogOut,
  Settings,
  Sparkles,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { LocaleToggle } from '@/components/layout/LocaleToggle';
import { ThemeToggle } from '@/components/layout/ThemeToggle';
import { Button } from '@/components/ui/button';
import { createClient } from '@/lib/supabase/client';
import { cn } from '@/lib/utils';

interface AppSidebarProps {
  userEmail: string | null;
  supabaseConfigured: boolean;
}

const NAV_ITEMS = [
  { href: '/library', key: 'library', icon: BookMarked },
  { href: '/discover', key: 'discover', icon: Compass },
  { href: '/notes', key: 'notes', icon: Highlighter },
  { href: '/chat', key: 'chat', icon: Sparkles },
  { href: '/stats', key: 'stats', icon: BarChart3 },
  { href: '/settings', key: 'settings', icon: Settings },
] as const;

function SidebarNavItemContent({
  icon: Icon,
  label,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
}) {
  const { pending } = useLinkStatus();
  return (
    <>
      {pending ? (
        <Loader2 className="size-4 shrink-0 animate-spin text-[var(--accent-primary)]" />
      ) : (
        <Icon className="size-4 shrink-0" />
      )}
      <span className={cn('truncate', pending && 'text-[var(--accent-primary)]')}>
        {label}
      </span>
    </>
  );
}

export function AppSidebar({ userEmail, supabaseConfigured }: AppSidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const t = useTranslations();

  const handleSignOut = async () => {
    if (!supabaseConfigured) {
      return;
    }
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push('/login');
    router.refresh();
  };

  return (
    <aside className="hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-surface)]">
      {/* Brand Header */}
      <div className="flex items-center gap-3 border-b border-[var(--border-subtle)] px-5 py-5">
        <div className="flex size-9 items-center justify-center rounded-lg bg-[var(--accent-primary)] text-[var(--accent-primary-foreground)] shadow-xs">
          <BookOpenText className="size-5" />
        </div>
        <div className="min-w-0">
          <Link
            href="/library"
            className="block truncate font-serif text-lg font-semibold tracking-tight text-[var(--ink-primary)]"
          >
            {t('brand.name')}
          </Link>
          <p className="truncate text-[11px] text-[var(--ink-secondary)]">
            {t('theme.light')}
          </p>
        </div>
      </div>

      {/* Primary Navigation */}
      <nav aria-label="Primary" className="flex-1 space-y-1 px-3 py-4">
        {NAV_ITEMS.map(({ href, key, icon: Icon }) => {
          const active = pathname === href || pathname.startsWith(`${href}/`);
          return (
            <Link
              key={href}
              href={href}
              prefetch
              className={cn(
                'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors active:scale-[0.98]',
                active
                  ? 'border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--accent-primary)] shadow-xs'
                  : 'border border-transparent text-[var(--ink-secondary)] hover:bg-[var(--bg-elevated)]/60 hover:text-[var(--ink-primary)]'
              )}
            >
              <SidebarNavItemContent icon={Icon} label={t(`nav.${key}`)} />
            </Link>
          );
        })}
      </nav>

      {/* Editorial Footer Controls */}
      <div className="space-y-3 border-t border-[var(--border-subtle)] p-4">
        <div className="flex items-center justify-between gap-2">
          <LocaleToggle />
          <ThemeToggle compact />
        </div>

        {userEmail ? (
          <div className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2">
            <span className="truncate text-xs text-[var(--ink-secondary)]" title={userEmail}>
              {userEmail}
            </span>
            <button
              type="button"
              onClick={handleSignOut}
              title={t('nav.signOut')}
              className="cursor-pointer rounded p-1 text-[var(--ink-secondary)] transition-colors hover:text-[var(--accent-primary)]"
            >
              <LogOut className="size-3.5" />
            </button>
          </div>
        ) : (
          <Button asChild variant="secondary" size="sm" className="w-full">
            <Link href="/login">
              <LogIn className="size-3.5" />
              <span>{t('nav.signIn')}</span>
            </Link>
          </Button>
        )}
      </div>
    </aside>
  );
}
