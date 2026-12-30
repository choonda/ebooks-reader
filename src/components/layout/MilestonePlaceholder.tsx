import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';

interface MilestonePlaceholderProps {
  titleKey:
    | 'discoverTitle'
    | 'notesTitle'
    | 'chatTitle'
    | 'statsTitle'
    | 'settingsTitle';
  descKey:
    | 'discoverDesc'
    | 'notesDesc'
    | 'chatDesc'
    | 'statsDesc'
    | 'settingsDesc';
}

export async function MilestonePlaceholder({
  titleKey,
  descKey,
}: MilestonePlaceholderProps) {
  const t = await getTranslations('placeholders');

  return (
    <Card className="border-dashed bg-[var(--bg-elevated)]">
      <CardContent className="flex flex-col items-start gap-4 p-8 sm:p-10">
        <Badge variant="indexing">{t('comingSoon')}</Badge>
        <h1 className="font-serif text-2xl font-semibold tracking-tight text-[var(--ink-primary)]">
          {t(titleKey)}
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-[var(--ink-secondary)]">
          {t(descKey)}
        </p>
        <Button asChild variant="outline" size="sm" className="mt-2">
          <Link href="/library">
            <ArrowLeft className="size-4" />
            <span>{t('backToLibrary')}</span>
          </Link>
        </Button>
      </CardContent>
    </Card>
  );
}
