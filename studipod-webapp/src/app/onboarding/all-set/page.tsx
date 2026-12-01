import { PageTransition } from '@/components/motion/page-transition';
import { AllSetView } from '@/features/onboarding/components/finish/all-set-view';

export default function AllSetPage() {
  return (
    <PageTransition>
      <AllSetView />
    </PageTransition>
  );
}
