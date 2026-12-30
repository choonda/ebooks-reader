'use client';

import * as React from 'react';
import { BookOpen, Moon, Sun } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useTheme } from '@/components/providers/ThemeProvider';
import { cn } from '@/lib/utils';
import type { ThemeMode } from '@/types/domain';

const THEME_OPTIONS: Array<{
  mode: ThemeMode;
  icon: React.ComponentType<{ className?: string }>;
  swatch: string;
}> = [
  { mode: 'light', icon: Sun, swatch: '#FBF9F5' },
  { mode: 'sepia', icon: BookOpen, swatch: '#F3EAD8' },
  { mode: 'dark', icon: Moon, swatch: '#1B1A18' },
];

export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const { theme, setTheme } = useTheme();
  const t = useTranslations('theme');

  return (
    <div
      role="radiogroup"
      aria-label={t('label')}
      className="inline-flex items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-0.5"
    >
      {THEME_OPTIONS.map(({ mode, icon: Icon }) => {
        const active = theme === mode;
        return (
          <button
            key={mode}
            type="button"
            role="radio"
            aria-checked={active}
            title={t(mode)}
            onClick={() => setTheme(mode)}
            className={cn(
              'inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium transition-colors',
              active
                ? 'bg-[var(--bg-surface)] text-[var(--accent-primary)] shadow-xs'
                : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
            )}
          >
            <Icon className="size-3.5" />
            {!compact && <span>{t(mode)}</span>}
          </button>
        );
      })}
    </div>
  );
}
