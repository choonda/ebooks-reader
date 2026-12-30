import Link from 'next/link';
import {
  BookOpen,
  Compass,
  FileText,
  Search,
  Sparkles,
  Upload,
} from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';

export default async function LibraryPage() {
  const t = await getTranslations('library');

  return (
    <div className="space-y-8">
      {/* Top Toolbar */}
      <div className="flex flex-col gap-4 border-b border-[var(--border-subtle)] pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-serif text-3xl font-semibold tracking-tight text-[var(--ink-primary)]">
            {t('title')}
          </h1>
          <p className="mt-1.5 text-sm text-[var(--ink-secondary)]">
            {t('subtitle')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" asChild>
            <Link href="/discover">
              <Compass className="size-4" />
              <span>{t('discoverButton')}</span>
            </Link>
          </Button>
          <Button type="button" disabled title={t('milestoneNote')}>
            <Upload className="size-4" />
            <span>{t('uploadButton')}</span>
          </Button>
        </div>
      </div>

      {/* Filter & Search Bar (Wireframe 2.1) */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative max-w-md flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[var(--ink-secondary)]" />
          <Input
            type="search"
            placeholder={t('searchPlaceholder')}
            className="pl-9"
            disabled
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline" className="px-3 py-1.5">
            {t('filterStatusAll')}
          </Badge>
          <Badge variant="outline" className="px-3 py-1.5">
            {t('filterFormatAll')}
          </Badge>
          <Badge variant="none">{t('badgeNotIndexed')}</Badge>
          <Badge variant="ready">{t('badgeReady')}</Badge>
        </div>
      </div>

      {/* Warm Editorial Empty State */}
      <Card className="overflow-hidden border-dashed bg-[var(--bg-elevated)]">
        <CardContent className="flex flex-col items-center px-6 py-14 text-center sm:px-10">
          <div className="mb-5 flex size-16 items-center justify-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--accent-primary)] shadow-xs">
            <BookOpen className="size-7" />
          </div>

          <h2 className="font-serif text-2xl font-semibold tracking-tight text-[var(--ink-primary)]">
            {t('emptyTitle')}
          </h2>

          <p className="mt-3 max-w-xl text-sm leading-relaxed text-[var(--ink-secondary)]">
            {t('emptyDescription')}
          </p>

          {/* Key Feature Callouts */}
          <div className="mt-8 grid w-full max-w-3xl gap-3 text-left sm:grid-cols-3">
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
              <div className="mb-2 flex size-8 items-center justify-center rounded-lg bg-[var(--bg-elevated)] text-[var(--accent-primary)]">
                <Upload className="size-4" />
              </div>
              <p className="text-xs leading-relaxed font-medium text-[var(--ink-primary)]">
                {t('emptyHintUpload')}
              </p>
            </div>

            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
              <div className="mb-2 flex size-8 items-center justify-center rounded-lg bg-[var(--bg-elevated)] text-[var(--accent-primary)]">
                <FileText className="size-4" />
              </div>
              <p className="text-xs leading-relaxed font-medium text-[var(--ink-primary)]">
                {t('emptyHintPdf')}
              </p>
            </div>

            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
              <div className="mb-2 flex size-8 items-center justify-center rounded-lg bg-[var(--bg-elevated)] text-[var(--accent-primary)]">
                <Sparkles className="size-4" />
              </div>
              <p className="text-xs leading-relaxed font-medium text-[var(--ink-primary)]">
                {t('emptyHintAi')}
              </p>
            </div>
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Button type="button" disabled title={t('milestoneNote')}>
              <Upload className="size-4" />
              <span>{t('uploadButton')}</span>
            </Button>
            <Button variant="outline" asChild>
              <Link href="/discover">
                <Compass className="size-4" />
                <span>{t('discoverButton')}</span>
              </Link>
            </Button>
          </div>

          <p className="mt-5 text-xs text-[var(--ink-secondary)]">
            {t('milestoneNote')}
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
