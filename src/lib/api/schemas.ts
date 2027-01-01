import { z } from 'zod';

export const localeSchema = z.enum(['zh', 'en']);

export const themeModeSchema = z.enum(['light', 'sepia', 'dark']);

export const fontFamilySchema = z.enum(['serif', 'sans']);

export const layoutModeSchema = z.enum(['pure', 'two-panel', 'three-panel']);

export const aiProviderSchema = z.enum(['gemini', 'openai', 'deepseek', 'openrouter']);

export const highlightColorSchema = z.enum(['amber', 'sage', 'sky', 'rose']);

export const locatorSchema = z.object({
  type: z.enum(['epub', 'pdf']),
  cfi: z.string().nullable().optional(),
  page: z.number().int().min(1).nullable().optional(),
  chapterTitle: z.string().nullable().optional(),
  quote: z.string().nullable().optional(),
});

export const themePrefsSchema = z.object({
  theme: themeModeSchema.optional(),
  fontFamily: fontFamilySchema.optional(),
  fontSize: z.number().int().min(12).max(32).optional(),
  lineHeight: z.number().min(1.2).max(2.4).optional(),
  pdfTintEnabled: z.boolean().optional(),
  layoutMode: layoutModeSchema.optional(),
});

export const updateSettingsSchema = z
  .object({
    locale: localeSchema.optional(),
    themePrefs: themePrefsSchema.optional(),
    aiProvider: aiProviderSchema.optional(),
    aiModel: z.string().trim().min(1).max(120).optional(),
    customBaseUrl: z
      .string()
      .trim()
      .url('customBaseUrl must be a valid URL.')
      .nullable()
      .optional()
      .or(z.literal('').transform(() => null)),
  })
  .strict();

export type UpdateSettingsInput = z.infer<typeof updateSettingsSchema>;

export const bookFormatSchema = z.enum(['epub', 'pdf']);

export const bookSourceTypeSchema = z.enum(['upload', 'gutendex', 'opds']);

export const bookStatusSchema = z.enum(['want', 'reading', 'finished']);

export const indexStatusSchema = z.enum(['none', 'indexing', 'ready', 'failed']);

export const createBookSchema = z.object({
  id: z.string().uuid('Book id must be a valid UUID.'),
  title: z.string().trim().min(1, 'Book title is required.').max(300),
  author: z.string().trim().max(300).optional().default('Unknown'),
  description: z.string().trim().max(5000).nullable().optional(),
  coverPath: z.string().trim().max(1000).nullable().optional(),
  format: bookFormatSchema,
  sourceType: bookSourceTypeSchema.optional().default('upload'),
  sourceExternalId: z.string().trim().max(300).nullable().optional(),
  storagePath: z.string().trim().min(1, 'storagePath is required.').max(1000),
  fileSizeBytes: z.number().int().min(1).max(104_857_600),
  metadata: z.record(z.unknown()).optional().default({}),
});

export const updateBookSchema = z
  .object({
    title: z.string().trim().min(1).max(300).optional(),
    author: z.string().trim().min(1).max(300).optional(),
    description: z.string().trim().max(5000).nullable().optional(),
    coverPath: z.string().trim().max(1000).nullable().optional(),
    status: bookStatusSchema.optional(),
    progressPct: z.number().min(0).max(1).optional(),
    lastLocator: locatorSchema.nullable().optional(),
    metadata: z.record(z.unknown()).optional(),
  })
  .strict();

export const enrichBookSchema = z.object({
  query: z.string().trim().max(300).optional(),
  isbn: z.string().trim().max(40).optional(),
});

export const discoverImportSchema = z.object({
  sourceType: z.enum(['gutendex', 'opds']),
  sourceExternalId: z.string().trim().max(300).nullable().optional(),
  title: z.string().trim().min(1, 'Title is required.').max(300),
  author: z.string().trim().max(300).optional().default('Unknown'),
  description: z.string().trim().max(5000).nullable().optional(),
  coverUrl: z.string().trim().url().nullable().optional(),
  downloadUrl: z.string().trim().url('downloadUrl must be a valid URL.'),
  format: bookFormatSchema,
});

export const createHighlightSchema = z.object({
  bookId: z.string().uuid('bookId must be a valid UUID.'),
  color: highlightColorSchema.default('amber'),
  quoteText: z.string().trim().min(1, 'quoteText is required.').max(8000),
  noteText: z.string().trim().max(8000).optional().default(''),
  chapterTitle: z.string().trim().max(300).optional().default(''),
  locator: locatorSchema,
  progressPct: z.number().min(0).max(1).optional().default(0),
  tagIds: z.array(z.string().uuid()).max(20).optional().default([]),
});

export const updateHighlightSchema = z
  .object({
    color: highlightColorSchema.optional(),
    noteText: z.string().trim().max(8000).optional(),
    tagIds: z.array(z.string().uuid()).max(20).optional(),
  })
  .strict();

export const createTagSchema = z.object({
  name: z.string().trim().min(1, 'Tag name is required.').max(50),
  color: z.string().trim().min(1).max(30).optional().default('stone'),
});


