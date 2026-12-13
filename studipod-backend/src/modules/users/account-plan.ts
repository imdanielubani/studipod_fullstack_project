import { Plan } from '../../database/prisma/generated/client';

// A candidate's plan (`users.plan`): Free for everyone by default, Plus when an administrator
// sets it (billing doesn't exist yet). Creating a study group needs Plus.

export const PLANS = ['free', 'plus'] as const;
export type PlanValue = (typeof PLANS)[number];

export const PLAN_TO_API: Record<Plan, PlanValue> = {
  [Plan.FREE]: 'free',
  [Plan.PLUS]: 'plus',
};

export const PLAN_FROM_API: Record<PlanValue, Plan> = {
  free: Plan.FREE,
  plus: Plan.PLUS,
};
