import { ApiException } from '../../../common/exceptions/api.exception';
import { resolveActivityRange } from './activity-range';

const NOW = new Date('2026-12-12T14:30:00.000Z');

function problemsOf(action: () => unknown): unknown {
  try {
    action();
  } catch (error) {
    expect(error).toBeInstanceOf(ApiException);
    return error;
  }
  throw new Error('Expected VALIDATION_FAILED');
}

describe('resolveActivityRange', () => {
  it('counts today from midnight UTC to now, one bar per hour', () => {
    const range = resolveActivityRange('today', {}, NOW);
    expect(range.from.toISOString()).toBe('2026-12-12T00:00:00.000Z');
    expect(range.to).toEqual(NOW);
    expect(range.bucket).toBe('hour');
    expect(range.starts).toHaveLength(15);
  });

  it('covers whole UTC days ending today for the rolling periods', () => {
    const range = resolveActivityRange('7d', {}, NOW);
    expect(range.from.toISOString()).toBe('2026-12-06T00:00:00.000Z');
    expect(range.bucket).toBe('day');
    expect(range.starts).toHaveLength(7);
    expect(resolveActivityRange('90d', {}, NOW).starts).toHaveLength(90);
  });

  it('includes both ends of a custom range', () => {
    const range = resolveActivityRange('custom', { from: '2026-11-01', to: '2026-11-30' }, NOW);
    expect(range.from.toISOString()).toBe('2026-11-01T00:00:00.000Z');
    expect(range.to.toISOString()).toBe('2026-12-01T00:00:00.000Z');
    expect(range.starts).toHaveLength(30);
  });

  it('shows a single custom day by hour, and stops a range ending today at now', () => {
    const day = resolveActivityRange('custom', { from: '2026-12-01', to: '2026-12-01' }, NOW);
    expect(day.bucket).toBe('hour');
    expect(day.starts).toHaveLength(24);
    const toToday = resolveActivityRange('custom', { from: '2026-12-10', to: '2026-12-12' }, NOW);
    expect(toToday.to).toEqual(NOW);
    expect(toToday.starts).toHaveLength(3);
  });

  it('names the field for missing, impossible, reversed, future and too long ranges', () => {
    expect(problemsOf(() => resolveActivityRange('custom', {}, NOW))).toMatchObject({
      details: [
        { field: 'from', issue: 'invalid' },
        { field: 'to', issue: 'invalid' },
      ],
    });
    expect(
      problemsOf(() =>
        resolveActivityRange('custom', { from: '2026-02-30', to: '2026-03-01' }, NOW),
      ),
    ).toMatchObject({ details: [{ field: 'from', issue: 'invalid' }] });
    expect(
      problemsOf(() =>
        resolveActivityRange('custom', { from: '2026-12-05', to: '2026-12-01' }, NOW),
      ),
    ).toMatchObject({ details: [{ field: 'from', issue: 'after_to' }] });
    expect(
      problemsOf(() =>
        resolveActivityRange('custom', { from: '2026-12-01', to: '2026-12-13' }, NOW),
      ),
    ).toMatchObject({ details: [{ field: 'to', issue: 'future' }] });
    expect(
      problemsOf(() =>
        resolveActivityRange('custom', { from: '2025-01-01', to: '2026-12-01' }, NOW),
      ),
    ).toMatchObject({ details: [{ field: 'from', issue: 'too_long' }] });
  });
});
