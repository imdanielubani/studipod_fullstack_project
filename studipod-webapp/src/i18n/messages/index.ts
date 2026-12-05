import core from './en-GB.json';
import appShell from './en-GB/app-shell.json';
import examDirectory from './en-GB/exam-directory.json';
import exams from './en-GB/exams.json';
import home from './en-GB/home.json';
import onboardingDays from './en-GB/onboarding-exam-days.json';
import onboardingDone from './en-GB/onboarding-finish.json';
import onboardingLocation from './en-GB/onboarding-location.json';
import onboardingProfessionExam from './en-GB/onboarding-profession-exam.json';
import onboardingSubjectsStyle from './en-GB/onboarding-subjects-style.json';
import partners from './en-GB/partners.json';

/**
 * British English messages. Shared and authentication copy lives in en-GB.json; each group
 * of onboarding steps keeps its copy in its own file under en-GB/, merged into the
 * "Onboarding" namespace here. The app shell ("Shell"), Home ("Home"), My examinations
 * ("Exams"), the Exam directory ("ExamDirectory") and Find partners ("Partners")
 * keep theirs in en-GB/ too.
 */
export const messages = {
  ...core,
  ...appShell,
  ...home,
  ...exams,
  ...examDirectory,
  ...partners,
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
