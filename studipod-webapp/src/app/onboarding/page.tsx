import { PageTransition } from '@/components/motion/page-transition';
import { OnboardingEntry } from '@/features/onboarding/components/onboarding-entry';

export default function OnboardingPage() {
  return (
    <PageTransition>
      <OnboardingEntry />
    </PageTransition>
  );
}
