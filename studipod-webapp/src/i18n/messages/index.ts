import core from './en-GB.json';
import appPrompts from './en-GB/app-prompts.json';
import appShell from './en-GB/app-shell.json';
import availability from './en-GB/availability.json';
import billing from './en-GB/billing.json';
import calendar from './en-GB/calendar.json';
import examDirectory from './en-GB/exam-directory.json';
import exams from './en-GB/exams.json';
import feedComposer from './en-GB/feed/feed-composer.json';
import feedCore from './en-GB/feed/feed-core.json';
import feedHome from './en-GB/feed/feed-home.json';
import feedPeople from './en-GB/feed/feed-people.json';
import feedPost from './en-GB/feed/feed-post.json';
import feedProfile from './en-GB/feed/feed-profile.json';
import feedReels from './en-GB/feed/feed-reels.json';
import feedStories from './en-GB/feed/feed-stories.json';
import feedback from './en-GB/feedback.json';
import groups from './en-GB/groups.json';
import help from './en-GB/help.json';
import home from './en-GB/home.json';
import legal from './en-GB/legal.json';
import marketing from './en-GB/marketing.json';
import messagesCopy from './en-GB/messages.json';
import moderation from './en-GB/moderation.json';
import notifications from './en-GB/notifications.json';
import onboardingDays from './en-GB/onboarding-exam-days.json';
import onboardingDone from './en-GB/onboarding-finish.json';
import onboardingLocation from './en-GB/onboarding-location.json';
import onboardingProfessionExam from './en-GB/onboarding-profession-exam.json';
import onboardingSubjectsStyle from './en-GB/onboarding-subjects-style.json';
import partners from './en-GB/partners.json';
import profile from './en-GB/profile.json';
import resources from './en-GB/resources.json';
import settings from './en-GB/settings.json';
import sessions from './en-GB/sessions.json';
import sessionsNew from './en-GB/sessions-new.json';
import sessionsRequests from './en-GB/sessions-requests.json';

/**
 * British English messages. Shared and authentication copy lives in en-GB.json; each group
 * of onboarding steps keeps its copy in its own file under en-GB/, merged into the
 * "Onboarding" namespace here. The app shell ("Shell") and its install and push invitations ("AppPrompts"), Home ("Home"), My examinations
 * ("Exams"), the Exam directory ("ExamDirectory"), Find partners ("Partners"), Messages
 * ("Messages"), Groups ("Groups"), account standing and appeals ("Moderation"), the bell and notification
 * settings ("Notifications"), your profile ("Profile"), Settings ("Settings"), Plan & billing ("Billing"), Help & support ("Help"), the Resource library ("Resources") the legal documents ("Legal") and the public How it works and Pricing pages ("Marketing") keep theirs in en-GB/ too.
 * Sessions ("Sessions") is split by area: the page and Upcoming, Requests and History, and
 * New session. Session feedback ("Feedback"), Calendar ("Calendar") and Availability
 * ("Availability") have their own files. The Feed ("Feed") is split by area under en-GB/feed/:
 * the feed and post card, New post and New reel, posts and safety, reels, stories, search
 * and suggestions, and profiles.
 */
export const messages = {
  ...core,
  ...appShell,
  ...appPrompts,
  ...home,
  ...exams,
  ...examDirectory,
  ...partners,
  ...messagesCopy,
  ...groups,
  ...moderation,
  ...notifications,
  ...settings,
  ...billing,
  ...profile,
  ...help,
  ...resources,
  ...legal,
  ...marketing,
  Sessions: { ...sessions.Sessions, ...sessionsRequests, ...sessionsNew },
  ...feedback,
  ...calendar,
  ...availability,
  Feed: {
    ...feedCore,
    ...feedHome,
    ...feedComposer,
    ...feedPost,
    ...feedReels,
    ...feedStories,
    ...feedPeople,
    ...feedProfile,
  },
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
