import { notFound } from 'next/navigation';

import { PageTransition } from '@/components/motion/page-transition';
import { OnboardingStepView } from '@/features/onboarding/components/onboarding-step-view';
import { STEP_IDS, isStepId } from '@/features/onboarding/lib/steps';

export const dynamicParams = false;

export function generateStaticParams() {
  return STEP_IDS.map((step) => ({ step }));
}

export default async function OnboardingStepPage({ params }: PageProps<'/onboarding/[step]'>) {
  const { step } = await params;
  if (!isStepId(step)) notFound();
  return (
    <PageTransition>
      <OnboardingStepView step={step} />
    </PageTransition>
  );
}
