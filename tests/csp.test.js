import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

// The meta CSP allows exactly one inline script (Google Analytics) by hash.
// If someone edits the snippet, analytics would silently break; this catches it.
describe('Content-Security-Policy', () => {
  it('hash matches the inline analytics script', () => {
    const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
    const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
    expect(inline).toHaveLength(1);
    const hash = createHash('sha256').update(inline[0]).digest('base64');
    expect(html).toContain(`'sha256-${hash}'`);
  });
});
