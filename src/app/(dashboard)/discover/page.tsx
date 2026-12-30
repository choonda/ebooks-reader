import { Compass, Rss } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import { GutendexBrowser } from '@/components/discover/GutendexBrowser';
import { OpdsBrowser } from '@/components/discover/OpdsBrowser';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { isSupabaseConfigured } from '@/lib/env';

export default async function DiscoverPage() {
  const t = await getTranslations('discover');
  const supabaseConfigured = isSupabaseConfigured();

  return (
    <div className="space-y-6">
      <div className="border-b border-[var(--border-subtle)] pb-6">
        <h1 className="font-serif text-3xl font-semibold tracking-tight text-[var(--ink-primary)]">
          {t('title')}
        </h1>
        <p className="mt-1.5 max-w-2xl text-sm text-[var(--ink-secondary)]">
          {t('subtitle')}
        </p>
      </div>

      <Tabs defaultValue="gutendex">
        <TabsList>
          <TabsTrigger value="gutendex">
            <Compass className="size-4" />
            <span>{t('tabGutendex')}</span>
          </TabsTrigger>
          <TabsTrigger value="opds">
            <Rss className="size-4" />
            <span>{t('tabOpds')}</span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="gutendex">
          <GutendexBrowser supabaseConfigured={supabaseConfigured} />
        </TabsContent>

        <TabsContent value="opds">
          <OpdsBrowser supabaseConfigured={supabaseConfigured} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
