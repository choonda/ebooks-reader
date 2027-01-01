'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  BookOpen,
  Compass,
  FileText,
  Loader2,
  Search,
  Sparkles,
  Upload,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { BookCard } from '@/components/library/BookCard';
import { IndexProgressModal } from '@/components/library/IndexProgressModal';
import { MetadataEnrichModal } from '@/components/library/MetadataEnrichModal';
import { UploadDropzone } from '@/components/library/UploadDropzone';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import type { Book, BookFormat, BookStatus, IndexStatus } from '@/types/domain';

interface BookshelfViewProps {
  initialBooks: Book[];
  supabaseConfigured: boolean;
}

export function BookshelfView({
  initialBooks,
  supabaseConfigured,
}: BookshelfViewProps) {
  const t = useTranslations('library');

  const [books, setBooks] = React.useState<Book[]>(initialBooks);
  const [showUploader, setShowUploader] = React.useState(false);
  const searchInputRef = React.useRef<HTMLInputElement | null>(null);

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== '/') return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }
      e.preventDefault();
      searchInputRef.current?.focus();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Filters
  const [searchQuery, setSearchQuery] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState<'all' | BookStatus>('all');
  const [formatFilter, setFormatFilter] = React.useState<'all' | BookFormat>('all');
  const [indexFilter, setIndexFilter] = React.useState<'all' | IndexStatus>('all');
  const [sortBy, setSortBy] = React.useState<'last_read_at' | 'created_at' | 'title'>(
    'last_read_at'
  );

  // Modals
  const [editingBook, setEditingBook] = React.useState<Book | null>(null);
  const [indexingBook, setIndexingBook] = React.useState<Book | null>(null);
  const [deletingBook, setDeletingBook] = React.useState<Book | null>(null);
  const [isDeleting, setIsDeleting] = React.useState(false);

  const filteredBooks = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    return books
      .filter((b) => {
        if (statusFilter !== 'all' && b.status !== statusFilter) return false;
        if (formatFilter !== 'all' && b.format !== formatFilter) return false;
        if (indexFilter !== 'all' && b.indexStatus !== indexFilter) return false;
        if (
          q &&
          !b.title.toLowerCase().includes(q) &&
          !b.author.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'title') {
          return a.title.localeCompare(b.title);
        }
        if (sortBy === 'created_at') {
          return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
        }
        const aTime = a.lastReadAt
          ? new Date(a.lastReadAt).getTime()
          : new Date(a.createdAt).getTime();
        const bTime = b.lastReadAt
          ? new Date(b.lastReadAt).getTime()
          : new Date(b.createdAt).getTime();
        return bTime - aTime;
      });
  }, [books, searchQuery, statusFilter, formatFilter, indexFilter, sortBy]);

  const continueReadingBooks = React.useMemo(
    () => books.filter((b) => b.status === 'reading').slice(0, 4),
    [books]
  );

  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    statusFilter !== 'all' ||
    formatFilter !== 'all' ||
    indexFilter !== 'all';

  const handleUploaded = (newBook: Book) => {
    setBooks((prev) => [newBook, ...prev]);
  };

  const handleUpdated = (updated: Book) => {
    setBooks((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
  };

  const handleConfirmDelete = async () => {
    if (!deletingBook) return;
    setIsDeleting(true);
    try {
      const res = await fetch(`/api/books/${deletingBook.id}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        setBooks((prev) => prev.filter((b) => b.id !== deletingBook.id));
        setDeletingBook(null);
      }
    } finally {
      setIsDeleting(false);
    }
  };

  const resetFilters = () => {
    setSearchQuery('');
    setStatusFilter('all');
    setFormatFilter('all');
    setIndexFilter('all');
  };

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
          <Button
            type="button"
            onClick={() => setShowUploader((prev) => !prev)}
          >
            <Upload className="size-4" />
            <span>{showUploader ? t('closeUpload') : t('uploadButton')}</span>
          </Button>
        </div>
      </div>

      {/* Collapsible Drag & Drop Uploader */}
      {showUploader && (
        <UploadDropzone
          supabaseConfigured={supabaseConfigured}
          onUploaded={handleUploaded}
        />
      )}

      {/* Search & Filter Controls */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative max-w-md flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[var(--ink-secondary)]" />
          <Input
            ref={searchInputRef}
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t('searchPlaceholder')}
            className="pl-9"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label={t('filterStatusAll')}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | BookStatus)}
            className="h-9 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-xs font-medium text-[var(--ink-primary)]"
          >
            <option value="all">{t('filterStatusAll')}</option>
            <option value="want">{t('filterStatusWant')}</option>
            <option value="reading">{t('filterStatusReading')}</option>
            <option value="finished">{t('filterStatusFinished')}</option>
          </select>

          <select
            aria-label={t('filterFormatAll')}
            value={formatFilter}
            onChange={(e) => setFormatFilter(e.target.value as 'all' | BookFormat)}
            className="h-9 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-xs font-medium text-[var(--ink-primary)]"
          >
            <option value="all">{t('filterFormatAll')}</option>
            <option value="epub">EPUB</option>
            <option value="pdf">PDF</option>
          </select>

          <select
            aria-label={t('filterIndexAll')}
            value={indexFilter}
            onChange={(e) => setIndexFilter(e.target.value as 'all' | IndexStatus)}
            className="h-9 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-xs font-medium text-[var(--ink-primary)]"
          >
            <option value="all">{t('filterIndexAll')}</option>
            <option value="none">{t('badgeNotIndexed')}</option>
            <option value="ready">{t('badgeReady')}</option>
            <option value="failed">{t('badgeFailed')}</option>
          </select>

          <select
            aria-label={t('sortRecent')}
            value={sortBy}
            onChange={(e) =>
              setSortBy(e.target.value as 'last_read_at' | 'created_at' | 'title')
            }
            className="h-9 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-xs font-medium text-[var(--ink-primary)]"
          >
            <option value="last_read_at">{t('sortRecent')}</option>
            <option value="created_at">{t('sortAdded')}</option>
            <option value="title">{t('sortTitle')}</option>
          </select>
        </div>
      </div>

      {/* Continue Reading Section */}
      {continueReadingBooks.length > 0 && !hasActiveFilters && (
        <section className="space-y-3">
          <h2 className="font-serif text-lg font-semibold text-[var(--ink-primary)]">
            {t('continueReading')}
          </h2>
          <div className="grid gap-3 md:grid-cols-2">
            {continueReadingBooks.map((book) => (
              <BookCard
                key={`continue-${book.id}`}
                book={book}
                compact
                onEdit={setEditingBook}
                onDelete={setDeletingBook}
                onIndex={setIndexingBook}
              />
            ))}
          </div>
        </section>
      )}

      {/* Main Bookshelf Grid or Empty State */}
      {books.length === 0 ? (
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
              <Button type="button" onClick={() => setShowUploader(true)}>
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

            {!supabaseConfigured && (
              <p className="mt-4 text-xs text-[var(--ink-secondary)]">
                {t('unconfiguredHint')}
              </p>
            )}
          </CardContent>
        </Card>
      ) : filteredBooks.length === 0 ? (
        <Card className="border-dashed bg-[var(--bg-elevated)]">
          <CardContent className="flex flex-col items-center px-6 py-12 text-center">
            <h2 className="font-serif text-xl font-semibold text-[var(--ink-primary)]">
              {t('emptyFilterTitle')}
            </h2>
            <p className="mt-2 text-sm text-[var(--ink-secondary)]">
              {t('emptyFilterDesc')}
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="mt-4"
              onClick={resetFilters}
            >
              {t('resetFilters')}
            </Button>
          </CardContent>
        </Card>
      ) : (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-serif text-lg font-semibold text-[var(--ink-primary)]">
              {t('allBooks')}
            </h2>
            <Badge variant="secondary">
              {t('booksCount', { count: filteredBooks.length })}
            </Badge>
          </div>

          <div className="grid gap-5 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4">
            {filteredBooks.map((book) => (
              <BookCard
                key={book.id}
                book={book}
                onEdit={setEditingBook}
                onDelete={setDeletingBook}
                onIndex={setIndexingBook}
              />
            ))}
          </div>
        </section>
      )}

      {/* Metadata Edit & Enrich Modal */}
      <MetadataEnrichModal
        book={editingBook}
        open={Boolean(editingBook)}
        onOpenChange={(open) => {
          if (!open) setEditingBook(null);
        }}
        onUpdated={handleUpdated}
      />

      {/* On-Demand AI Vector Indexing Modal */}
      <IndexProgressModal
        book={indexingBook}
        open={Boolean(indexingBook)}
        onOpenChange={(open) => {
          if (!open) setIndexingBook(null);
        }}
        onProgressUpdated={({ bookId, indexStatus, indexProgress, totalChunks }) => {
          setBooks((prev) =>
            prev.map((b) =>
              b.id === bookId
                ? {
                    ...b,
                    indexStatus,
                    indexProgress,
                    totalChunks: totalChunks ?? b.totalChunks,
                  }
                : b
            )
          );
          setIndexingBook((prev) =>
            prev && prev.id === bookId
              ? {
                  ...prev,
                  indexStatus,
                  indexProgress,
                  totalChunks: totalChunks ?? prev.totalChunks,
                }
              : prev
          );
        }}
      />

      {/* Delete Confirmation Dialog */}
      <Dialog
        open={Boolean(deletingBook)}
        onOpenChange={(open) => {
          if (!open && !isDeleting) setDeletingBook(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{t('deleteConfirmTitle')}</DialogTitle>
            <DialogDescription>
              {deletingBook
                ? t('deleteConfirmDesc', { title: deletingBook.title })
                : ''}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={isDeleting}
              onClick={() => setDeletingBook(null)}
            >
              {t('cancel')}
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={isDeleting}
              onClick={() => void handleConfirmDelete()}
            >
              {isDeleting && <Loader2 className="size-4 animate-spin" />}
              <span>{isDeleting ? t('deleting') : t('confirmDelete')}</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
