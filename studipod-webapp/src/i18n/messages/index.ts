import core from './en-GB.json';
import onboardingDays from './en-GB/onboarding-exam-days.json';
import onboardingDone from './en-GB/onboarding-finish.json';
import onboardingLocation from './en-GB/onboarding-location.json';
import onboardingProfessionExam from './en-GB/onboarding-profession-exam.json';
import onboardingSubjectsStyle from './en-GB/onboarding-subjects-style.json';

/**
 * British English messages. Shared and authentication copy lives in en-GB.json; each group
 * of onboarding steps keeps its copy in its own file under en-GB/, merged into the
 * "Onboarding" namespace here.
 */
export const messages = {
  ...core,
  Onboarding: {
    ...core.Onboarding,
    ...onboardingLocation,
    ...onboardingProfessionExam,
    ...onboardingSubjectsStyle,
    ...onboardingDays,
    ...onboardingDone,
  },
};

export type Messages = typeof messages;
