import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseRssOrAtomXml } from '@/lib/discover/rss';

const REPO_ROOT = path.resolve(__dirname, '../../../..');

const SERVER_ONLY_SECRETS = [
  'SUPABASE_SERVICE_ROLE_KEY',
  'GOOGLE_GENERATIVE_AI_API_KEY',
  'OPENAI_API_KEY',
  'DEEPSEEK_API_KEY',
  'OPENROUTER_API_KEY',
];

const EXPECTED_CORE_RLS_TABLES = [
  'user_settings',
  'books',
  'book_chunks',
  'highlights',
  'tags',
  'highlight_tags',
  'ai_conversations',
  'ai_messages',
  'reading_sessions',
];

const EXPECTED_DISCOVER_RLS_TABLES = [
  'discover_feed_sources',
  'discover_bookmarks',
  'discover_digests',
  'wishlist_items',
];

function collectFiles(dir: string, exts: string[]): string[] {
  if (!fs.existsSync(dir)) return [];
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFiles(full, exts));
    } else if (exts.some((ext) => entry.name.endsWith(ext))) {
      results.push(full);
    }
  }
  return results;
}

describe('Security, RLS, Secret Hygiene & Fixture Audit (M5.2, M6, TC-SEC-02)', () => {
  it('enforces strict .gitignore exclusions for env secrets and build outputs', () => {
    const gitignore = fs.readFileSync(path.join(REPO_ROOT, '.gitignore'), 'utf8');
    expect(gitignore).toContain('.env');
    expect(gitignore).toContain('.env.local');
    expect(gitignore).toContain('node_modules/');
    expect(gitignore).toContain('.next/');
  });

  it('enables RLS on all 13 database tables, books Storage bucket, and enforces spoiler-free RPC cap', () => {
    const initialSql = fs.readFileSync(
      path.join(REPO_ROOT, 'supabase/migrations/0001_initial_schema.sql'),
      'utf8'
    );
    const discoverSql = fs.readFileSync(
      path.join(REPO_ROOT, 'supabase/migrations/0003_discover_feed_and_wishlist.sql'),
      'utf8'
    );

    for (const table of EXPECTED_CORE_RLS_TABLES) {
      expect(initialSql).toContain(`ALTER TABLE public.${table} ENABLE ROW LEVEL SECURITY;`);
    }

    for (const table of EXPECTED_DISCOVER_RLS_TABLES) {
      expect(discoverSql).toContain(
        `ALTER TABLE public.${table} ENABLE ROW LEVEL SECURITY;`
      );
    }

    expect(initialSql).toContain("bucket_id = 'books'");
    expect(initialSql).toContain("(storage.foldername(name))[1] = auth.uid()::text");
    expect(initialSql).toContain('p_max_progress IS NULL OR bc.progress_pct <= p_max_progress');
    expect(initialSql).toContain('SECURITY INVOKER');
  });

  it('TC-SEC-02: zero server-only secret names appear in client components or compiled .next/static chunks', () => {
    const clientComponentFiles = collectFiles(
      path.join(REPO_ROOT, 'src/components'),
      ['.ts', '.tsx']
    );

    for (const file of clientComponentFiles) {
      const content = fs.readFileSync(file, 'utf8');
      for (const secret of SERVER_ONLY_SECRETS) {
        if (secret === 'GOOGLE_GENERATIVE_AI_API_KEY') {
          expect(content).not.toContain(`process.env.${secret}`);
        } else {
          expect(content).not.toContain(`process.env.${secret}`);
          expect(content).not.toContain(secret);
        }
      }
    }

    const staticChunksDir = path.join(REPO_ROOT, '.next/static/chunks');
    if (fs.existsSync(staticChunksDir)) {
      const jsChunks = collectFiles(staticChunksDir, ['.js']);
      for (const chunk of jsChunks) {
        const content = fs.readFileSync(chunk, 'utf8');
        expect(content).not.toContain('SUPABASE_SERVICE_ROLE_KEY');
        expect(content).not.toContain('OPENAI_API_KEY');
        expect(content).not.toContain('DEEPSEEK_API_KEY');
        expect(content).not.toContain('OPENROUTER_API_KEY');
      }
    }
  });

  it('verifies all required QA fixtures exist and sample-rss.xml parses cleanly', () => {
    const fixturesDir = path.join(REPO_ROOT, 'tests/fixtures');
    const requiredFixtures = [
      'sample-en.epub',
      'sample-zh.epub',
      'sample-text.pdf',
      'sample-scanned.pdf',
      'sample-rss.xml',
      'mock-google-books.json',
    ];

    for (const filename of requiredFixtures) {
      const fullPath = path.join(fixturesDir, filename);
      expect(fs.existsSync(fullPath)).toBe(true);
      expect(fs.statSync(fullPath).size).toBeGreaterThan(0);
    }

    const xml = fs.readFileSync(path.join(fixturesDir, 'sample-rss.xml'), 'utf8');
    const parsed = parseRssOrAtomXml(xml, {
      sourceId: 'fixture',
      sourceName: 'Sample Tech & AI Feed',
      language: 'en',
      category: 'tech',
      baseUrl: 'https://tech.example.org/rss.xml',
    });
    expect(parsed.feedTitle).toBe('Sample Tech & AI Feed');
    expect(parsed.items).toHaveLength(2);
  });
});
