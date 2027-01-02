'use client';

import * as React from 'react';
import Link, { useLinkStatus } from 'next/link';
import { usePathname } from 'next/navigation';
import {
  BarChart3,
  BookMarked,
  Compass,
  Highlighter,
  Loader2,
  Sparkles,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { cn } from '@/lib/utils';

const MOBILE_TABS = [
  { href: '/library', key: 'library', icon: BookMarked },
  { href: '/discover', key: 'discover', icon: Compass },
  { href: '/notes', key: 'notes', icon: Highlighter },
  { href: '/chat', key: 'chat', icon: Sparkles },
  { href: '/stats', key: 'stats', icon: BarChart3 },
] as const;

function MobileTabContent({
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
        <Loader2 className="size-4.5 animate-spin text-[var(--accent-primary)]" />
      ) : (
        <Icon className="size-4.5" />
      )}
      <span
        className={cn(
          'max-w-full truncate px-1',
          pending && 'text-[var(--accent-primary)]'
        )}
      >
        {label}
      </span>
    </>
  );
}

export function MobileBottomNav() {
  const pathname = usePathname();
  const t = useTranslations('nav');

  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden"
    >
      <div className="mx-auto grid max-w-lg grid-cols-5 px-1 py-1.5">
        {MOBILE_TABS.map(({ href, key, icon: Icon }) => {
          const active = pathname === href || pathname.startsWith(`${href}/`);
          return (
            <Link
              key={href}
              href={href}
              prefetch
              className={cn(
                'flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-lg py-1.5 text-[11px] font-medium transition-colors active:scale-95',
                active
                  ? 'text-[var(--accent-primary)]'
                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              )}
            >
              <MobileTabContent icon={Icon} label={t(key)} />
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
