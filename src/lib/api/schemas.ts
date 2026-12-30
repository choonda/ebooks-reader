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
