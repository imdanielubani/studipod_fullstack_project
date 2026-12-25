import { GROUP_RULES } from '../groups/groups.constants';
import { DEFAULT_MATCHING_SETTINGS } from '../matching/matching.constants';

// The starter plans, from the webapp's earlier sample Plan & billing pages, in US dollars.
// Added once, when billing_plans is empty (BillingSeedSync); after that administrators edit
// them in Billing › Plans & pricing. Free's limits are what the API enforced before plans
// existed: the weekly partner request limit from Matching (5 by default) and no study
// groups (creating one needed Plus). Plus may be the admin of up to 10 groups.

export interface PlanSeed {
  readonly key: string;
  readonly name: string;
  readonly description: string;
  readonly badge: string | null;
  readonly comingSoonLabel: string | null;
  readonly isDefault: boolean;
  readonly monthlyCents: number | null;
  readonly yearlyCents: number | null;
  readonly partnerRequestsPerWeek: number | null;
  readonly studyGroupsMax: number;
  readonly videoMinutesPerMonth: number | null;
  readonly videoFairUseHours: number | null;
  readonly prioritySupport: boolean;
  readonly groupMockSize: number | null;
  readonly examinerPractice: boolean;
  readonly features: readonly string[];
}

export const PLAN_SEEDS: readonly PlanSeed[] = [
  {
    key: 'free',
    name: 'Free',
    description: 'For trying StudiPod',
    badge: null,
    comingSoonLabel: null,
    isDefault: true,
    monthlyCents: null,
    yearlyCents: null,
    partnerRequestsPerWeek: DEFAULT_MATCHING_SETTINGS.weeklyRequestLimit,
    studyGroupsMax: 0,
    videoMinutesPerMonth: 60,
    videoFairUseHours: null,
    prioritySupport: false,
    groupMockSize: null,
    examinerPractice: false,
    features: [
      '60 video minutes a month',
      `${DEFAULT_MATCHING_SETTINGS.weeklyRequestLimit} partner requests a week`,
      'Unlimited text chat, groups and calendar',
    ],
  },
  {
    key: 'plus',
    name: 'Plus',
    description: 'For preparing seriously with partners',
    badge: 'Most popular',
    comingSoonLabel: null,
    isDefault: false,
    monthlyCents: 999,
    yearlyCents: 9588,
    partnerRequestsPerWeek: null,
    studyGroupsMax: GROUP_RULES.maxOwnedGroups,
    videoMinutesPerMonth: null,
    videoFairUseHours: 50,
    prioritySupport: true,
    groupMockSize: null,
    examinerPractice: false,
    features: [
      'Everything in Free',
      'Unlimited video minutes (fair use)',
      'Unlimited partner requests',
      'Create and run study groups',
      'Priority support, with a reply within 1 working day',
    ],
  },
  {
    key: 'premium',
    name: 'Premium',
    description: 'Join the waitlist to hear first',
    badge: null,
    comingSoonLabel: 'Coming in 2027',
    isDefault: false,
    monthlyCents: null,
    yearlyCents: null,
    partnerRequestsPerWeek: null,
    studyGroupsMax: GROUP_RULES.maxOwnedGroups,
    videoMinutesPerMonth: null,
    videoFairUseHours: 50,
    prioritySupport: true,
    groupMockSize: 6,
    examinerPractice: true,
    features: ['Everything in Plus', 'Group video mocks for up to 6', 'Examiner-marked practice'],
  },
];
