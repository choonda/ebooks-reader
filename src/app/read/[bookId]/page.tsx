import Link from 'next/link';
import { ArrowLeft, BookOpenText } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { isSupabaseConfigured } from '@/lib/env';
import { createClient } from '@/lib/supabase/server';

interface ReaderPreviewPageProps {
  params: Promise<{ bookId: string }>;
}

export default async function ReaderPreviewPage({ params }: ReaderPreviewPageProps) {
  const { bookId } = await params;
  const t = await getTranslations('reader');

  let title = bookId;
  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      const { data } = await supabase
        .from('books')
        .select('title')
        .eq('id', bookId)
        .maybeSingle<{ title: string }>();
      if (data?.title) {
        title = data.title;
      }
    } catch {
      // Keep bookId fallback
    }
  }

  return (
    <div className="flex min-h-dvh items-center justify-center bg-[var(--bg-canvas)] px-4 py-12">
      <Card className="w-full max-w-xl border-dashed bg-[var(--bg-elevated)]">
        <CardContent className="space-y-4 p-8">
          <div className="flex items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-xl bg-[var(--bg-surface)] text-[var(--accent-primary)]">
              <BookOpenText className="size-5" />
            </div>
            <Badge variant="indexing">Milestone 2</Badge>
          </div>
          <h1 className="font-serif text-2xl font-semibold text-[var(--ink-primary)]">
            {t('previewTitle')}
          </h1>
          <p className="text-sm leading-relaxed text-[var(--ink-secondary)]">
            {t('previewDesc', { title })}
          </p>
          <Button asChild variant="outline" size="sm">
            <Link href="/library">
              <ArrowLeft className="size-4" />
              <span>{t('backToLibrary')}</span>
            </Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
