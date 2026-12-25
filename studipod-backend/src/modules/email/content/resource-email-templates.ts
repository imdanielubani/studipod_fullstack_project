import { accountEmail } from './candidate-templates';
import { variable, type TemplateDefinition } from './template-definition';

// Resource library: the StudiPod team added a study document for one of the candidate's
// exams. Sent by the worker only to people who turned on email for "Resources" in Settings ›
// Notifications (it starts off).

const newResource = accountEmail({
  key: 'candidate.new-resource',
  name: 'New resource for your exam',
  description:
    'Sent when the StudiPod team adds a resource to the Resource library for one of the candidate’s exams, to people who turned on email for Resources.',
  group: 'Updates',
  eyebrow: 'Resource library',
  variables: [
    variable('examName', 'Exam name', 'PLAB 1'),
    variable('resourceTitle', 'Resource title', 'PLAB 1 High Yield Revision Checklist'),
  ],
  subject: 'New resource for {{examName}}: {{resourceTitle}}',
  heading: 'A new resource for your exam',
  body: 'The StudiPod team added {{resourceTitle}} to the Resource library for {{examName}}.\n\nOpen it to read the description and download it to your phone, tablet or laptop.',
  buttonLabel: 'Open the resource',
  sample: {
    examName: 'PLAB 1',
    resourceTitle: 'PLAB 1 High Yield Revision Checklist',
    link: 'https://app.studipod.com/resources',
  },
  reason:
    'You are receiving this email because email is on for Resources in your StudiPod settings. You can change it in Settings › Notifications.',
});

export const RESOURCE_EMAIL_TEMPLATES: readonly TemplateDefinition[] = [newResource];
