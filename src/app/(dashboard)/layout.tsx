import Link from 'next/link';
import { BookOpenText, Settings } from 'lucide-react';
import { AppSidebar } from '@/components/layout/AppSidebar';
import { LocaleToggle } from '@/components/layout/LocaleToggle';
import { MobileBottomNav } from '@/components/layout/MobileBottomNav';
import { SetupBanner } from '@/components/layout/SetupBanner';
import { ThemeToggle } from '@/components/layout/ThemeToggle';
import { getEnvReadiness } from '@/lib/env';
import { createClient } from '@/lib/supabase/server';

export default async function DashboardLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const readiness = getEnvReadiness();
  let userEmail: string | null = null;

  if (readiness.supabase) {
    try {
      const supabase = await createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      userEmail = user?.email ?? null;
    } catch {
      userEmail = null;
    }
  }

  return (
    <div className="flex min-h-dvh w-full max-w-full overflow-x-clip bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
      <AppSidebar userEmail={userEmail} supabaseConfigured={readiness.supabase} />

      <div className="flex min-w-0 w-full flex-1 flex-col">
        {/* Compact Mobile / Tablet Header */}
        <header className="sticky top-0 z-30 flex w-full items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 backdrop-blur-md sm:px-4 lg:hidden">
          <Link href="/library" className="flex min-w-0 items-center gap-2">
            <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-primary)] text-[var(--accent-primary-foreground)]">
              <BookOpenText className="size-4" />
            </div>
            <span className="truncate font-serif text-base font-semibold tracking-tight">
              ebooks-reader
            </span>
          </Link>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <LocaleToggle />
            <ThemeToggle compact />
            <Link
              href="/settings"
              className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
            >
              <Settings className="size-4" />
            </Link>
          </div>
        </header>

        <main className="mx-auto w-full min-w-0 max-w-6xl flex-1 px-4 py-6 pb-[calc(5.5rem+env(safe-area-inset-bottom))] sm:px-6 lg:px-8 lg:py-8 lg:pb-10">
          <SetupBanner readiness={readiness} />
          {children}
        </main>
      </div>

      <MobileBottomNav />
    </div>
  );
}
