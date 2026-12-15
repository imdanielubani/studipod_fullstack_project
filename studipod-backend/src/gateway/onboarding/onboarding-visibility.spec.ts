import { checkVisibility } from './onboarding-answers';

const STEP = {
  visibility: 'invite-only' as const,
  showProfession: false,
  showEducationLevel: true,
  showExamDate: false,
};

describe('checkVisibility', () => {
  it('stores the four onboarding choices and turns the Settings ones on when never saved', () => {
    expect(checkVisibility(STEP)).toEqual({
      ...STEP,
      showAvailability: true,
      useActivity: true,
    });
  });

  it('keeps the saved Settings choices when the onboarding step is saved again', () => {
    const saved = { ...STEP, showAvailability: false, useActivity: false };
    expect(checkVisibility({ ...STEP, visibility: 'everyone' }, saved)).toEqual({
      ...STEP,
      visibility: 'everyone',
      showAvailability: false,
      useActivity: false,
    });
  });

  it('takes every choice Settings sends', () => {
    const saved = { ...STEP, showAvailability: false, useActivity: false };
    expect(checkVisibility({ ...STEP, showAvailability: true, useActivity: false }, saved)).toEqual(
      { ...STEP, showAvailability: true, useActivity: false },
    );
  });

  it('drops anything else in the request', () => {
    const extra = { ...STEP, isAdmin: true } as typeof STEP;
    expect(checkVisibility(extra)).not.toHaveProperty('isAdmin');
  });
});
