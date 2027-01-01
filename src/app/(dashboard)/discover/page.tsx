import { BookHeart, Newspaper } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import { BookPicksAndWishlistView } from '@/components/discover/BookPicksAndWishlistView';
import { TechFeedView } from '@/components/discover/TechFeedView';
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

      <Tabs defaultValue="feed">
        <TabsList>
          <TabsTrigger value="feed">
            <Newspaper className="size-4" />
            <span>{t('tabFeed')}</span>
          </TabsTrigger>
          <TabsTrigger value="books">
            <BookHeart className="size-4" />
            <span>{t('tabBooks')}</span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="feed">
          <TechFeedView supabaseConfigured={supabaseConfigured} />
        </TabsContent>

        <TabsContent value="books">
          <BookPicksAndWishlistView supabaseConfigured={supabaseConfigured} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
