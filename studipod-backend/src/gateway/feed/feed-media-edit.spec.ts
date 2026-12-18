import { ApiException } from '../../common/exceptions/api.exception';
import { planMediaEdit, type ExistingMedia } from './feed-media-edit';

const media = (id: string): ExistingMedia => ({
  id,
  fileKey: `feed/me/${id}.png`,
  posterKey: null,
});
const existing = [media('a'), media('b'), media('c')];

function refusal(run: () => unknown): { issue: string | undefined } {
  try {
    run();
  } catch (error) {
    expect(error).toBeInstanceOf(ApiException);
    const { details } = error as ApiException;
    expect(details[0]?.field).toBe('media');
    return { issue: details[0]?.issue };
  }
  throw new Error('Expected a refusal');
}

describe('planMediaEdit', () => {
  it('keeps, moves, adds and removes in the order given', () => {
    const plan = planMediaEdit(existing, [
      { mediaId: 'c', alt: ' Cover ' },
      { uploadId: 'new', alt: '' },
      { mediaId: 'a', alt: 'First' },
    ]);
    expect(plan.keep).toEqual([
      { id: 'c', position: 1, description: 'Cover' },
      { id: 'a', position: 3, description: 'First' },
    ]);
    expect(plan.add).toEqual([{ uploadId: 'new', position: 2, description: null }]);
    expect(plan.removed.map((item) => item.id)).toEqual(['b']);
    expect(plan.changed).toBe(true);
  });

  it('counts only new words as no change', () => {
    const plan = planMediaEdit(existing, [
      { mediaId: 'a', alt: 'One' },
      { mediaId: 'b', alt: 'Two' },
      { mediaId: 'c', alt: 'Three' },
    ]);
    expect(plan.changed).toBe(false);
    expect(plan.removed).toEqual([]);
  });

  it('counts a new order as a change', () => {
    const plan = planMediaEdit(existing, [
      { mediaId: 'b', alt: '' },
      { mediaId: 'a', alt: '' },
      { mediaId: 'c', alt: '' },
    ]);
    expect(plan.changed).toBe(true);
  });

  it('removes everything for an empty list', () => {
    const plan = planMediaEdit(existing, []);
    expect(plan.removed).toHaveLength(3);
    expect(plan.changed).toBe(true);
  });

  it('refuses ids that are not in the post, repeats, and items without exactly one id', () => {
    expect(refusal(() => planMediaEdit(existing, [{ mediaId: 'zzz', alt: '' }])).issue).toBe(
      'mediaId',
    );
    expect(
      refusal(() =>
        planMediaEdit(existing, [
          { mediaId: 'a', alt: '' },
          { mediaId: 'a', alt: '' },
        ]),
      ).issue,
    ).toBe('unique');
    expect(
      refusal(() =>
        planMediaEdit(existing, [
          { uploadId: 'u', alt: '' },
          { uploadId: 'u', alt: '' },
        ]),
      ).issue,
    ).toBe('unique');
    expect(refusal(() => planMediaEdit(existing, [{ alt: '' }])).issue).toBe('exactlyOne');
    expect(
      refusal(() => planMediaEdit(existing, [{ mediaId: 'a', uploadId: 'u', alt: '' }])).issue,
    ).toBe('exactlyOne');
  });
});
