import { describe, expect, it } from 'vitest';
import { parseOpdsXml } from '@/lib/book-sources/opds';

const SAMPLE_OPDS_XML = `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom" xmlns:dc="http://purl.org/dc/terms/">
  <id>urn:uuid:sample-opds-catalog</id>
  <title>Public Domain Reading Room</title>
  <link rel="self" href="/feeds/opds" type="application/atom+xml;profile=opds-catalog;kind=navigation"/>
  <link rel="next" href="/feeds/opds?page=2" type="application/atom+xml;profile=opds-catalog" title="Page 2"/>

  <entry>
    <id>urn:cat:classics</id>
    <title>Classic Literature</title>
    <link rel="subsection" href="/feeds/opds/classics.xml" type="application/atom+xml;profile=opds-catalog;kind=acquisition"/>
  </entry>

  <entry>
    <id>urn:book:frankenstein</id>
    <title>Frankenstein</title>
    <author><name>Mary Shelley</name></author>
    <dc:language>en</dc:language>
    <summary>&lt;p&gt;The modern Prometheus.&lt;/p&gt;</summary>
    <link rel="http://opds-spec.org/image" href="/covers/frankenstein.jpg" type="image/jpeg"/>
    <link rel="http://opds-spec.org/acquisition/open-access" href="/books/frankenstein.epub" type="application/epub+zip"/>
    <link rel="http://opds-spec.org/acquisition/buy" href="/buy/frankenstein" type="application/epub+zip"/>
  </entry>

  <entry>
    <id>urn:book:manual</id>
    <title>Typography Handbook</title>
    <author><name>Editorial Press</name></author>
    <link rel="http://opds-spec.org/acquisition" href="https://cdn.example.org/handbook.pdf" type="application/pdf"/>
  </entry>
</feed>`;

describe('OPDS Atom/XML parser (TC-ING-04)', () => {
  it('extracts feedTitle, resolved navigationLinks, and EPUB/PDF acquisition entries', () => {
    const parsed = parseOpdsXml(
      SAMPLE_OPDS_XML,
      'https://catalog.example.org/feeds/opds'
    );

    expect(parsed.feedTitle).toBe('Public Domain Reading Room');
    expect(parsed.navigationLinks).toEqual([
      {
        title: 'Page 2',
        href: 'https://catalog.example.org/feeds/opds?page=2',
        rel: 'next',
      },
      {
        title: 'Classic Literature',
        href: 'https://catalog.example.org/feeds/opds/classics.xml',
        rel: 'subsection',
      },
    ]);

    expect(parsed.items).toHaveLength(2);
    expect(parsed.items[0]).toEqual({
      sourceType: 'opds',
      sourceExternalId: 'urn:book:frankenstein',
      title: 'Frankenstein',
      author: 'Mary Shelley',
      description: 'The modern Prometheus.',
      coverUrl: 'https://catalog.example.org/covers/frankenstein.jpg',
      language: 'en',
      format: 'epub',
      downloadUrl: 'https://catalog.example.org/books/frankenstein.epub',
    });

    expect(parsed.items[1]).toMatchObject({
      sourceType: 'opds',
      title: 'Typography Handbook',
      author: 'Editorial Press',
      format: 'pdf',
      downloadUrl: 'https://cdn.example.org/handbook.pdf',
    });
  });

  it('rejects non-Atom XML documents with 502 UPSTREAM_ERROR', () => {
    expect(() =>
      parseOpdsXml('<html><body>Not OPDS</body></html>', 'https://example.org/feed')
    ).toThrowError(/Atom <feed>/);
  });
});
