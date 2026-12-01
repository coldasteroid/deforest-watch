// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { RunStatusBadge, TierBadge } from './Badges';

describe('RunStatusBadge', () => {
  it('renders skipped scenes as an informational state, never an error', () => {
    const markup = renderToStaticMarkup(<RunStatusBadge status="skipped_no_clear_scene" />);

    expect(markup).toContain('No clear scene');
    // Amber, informational: this is the normal outcome from mid-June to
    // September, and must not borrow the failed run's red tone.
    expect(markup).toContain('tone-amber');
    expect(markup).not.toContain('tone-red');
  });

  it('distinguishes a failed run from a skipped one', () => {
    expect(renderToStaticMarkup(<RunStatusBadge status="failed" />)).toContain('tone-red');
  });
});

describe('TierBadge', () => {
  it.each(['watch', 'alert', 'critical'] as const)('labels %s in text, not colour alone', (tier) => {
    const markup = renderToStaticMarkup(<TierBadge tier={tier} />);
    // The three severity hues measure as inseparable by eye (ΔE 8.5 at normal
    // vision on this surface), so the written label is load-bearing.
    expect(markup.toLowerCase()).toContain(tier);
  });
});
