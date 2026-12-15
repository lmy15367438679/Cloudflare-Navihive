import { describe, it, expect } from 'vitest';
import { isBookmarkHtmlContent, parseBookmarkHtml } from '../utils/bookmarkParser';

const SAMPLE_CHROME_HTML = `<!DOCTYPE NETSCAPE-Bookmark-file-1>
<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">
<TITLE>Bookmarks</TITLE>
<H1>Bookmarks</H1>
<DL><p>
    <DT><H3 ADD_DATE="1700000000" PERSONAL_TOOLBAR_FOLDER="true">Bookmarks Bar</H3>
    <DL><p>
        <DT><A HREF="https://github.com/cloudflare" ICON="data:image/png;base64,AA==">GitHub &amp; Cloudflare</A>
        <DT><A HREF="javascript:void(0)">Bookmarklet</A>
        <DT><A HREF="chrome://settings">Settings</A>
        <DT><H3 ADD_DATE="1700000001">AI 工具</H3>
        <DL><p>
            <DT><A HREF="https://chatgpt.com/">ChatGPT</A>
            <DT><A HREF="https://chatgpt.com/">ChatGPT Duplicate</A>
            <DT><A HREF="https://claude.ai">Claude</A>
        </DL><p>
    </DL><p>
</DL><p>`;

describe('bookmark HTML parser', () => {
  it('detects Netscape bookmark HTML content', () => {
    expect(isBookmarkHtmlContent(SAMPLE_CHROME_HTML)).toBe(true);
    expect(isBookmarkHtmlContent('{"groups":[],"sites":[]}')).toBe(false);
  });

  it('parses folders, skips unsafe URLs, deduplicates within folder, and decodes entities', () => {
    const parsed = parseBookmarkHtml(SAMPLE_CHROME_HTML, { isPublic: 0 });

    expect(parsed.groups.map((g) => g.name)).toEqual(['浏览器书签', 'AI 工具']);
    expect(parsed.groups.every((g) => g.is_public === 0)).toBe(true);

    expect(parsed.sites).toHaveLength(3);
    expect(parsed.sites[0]).toMatchObject({
      name: 'GitHub & Cloudflare',
      url: 'https://github.com/cloudflare',
      icon: 'data:image/png;base64,AA==',
      is_public: 0,
    });
    expect(parsed.sites.slice(1).map((s) => s.name)).toEqual(['ChatGPT', 'Claude']);
  });
});
