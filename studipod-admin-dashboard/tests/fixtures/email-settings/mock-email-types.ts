import type { Audience, TemplateVariable } from '@/features/email-settings/api/contract';

/** One editable email as the backend defines it (test fake only). */
export type MockTemplateDefinition = {
  key: string;
  audience: Audience;
  group: string;
  name: string;
  description: string;
  variables: ReadonlyArray<TemplateVariable>;
  fields: ReadonlyArray<{
    key: string;
    label: string;
    kind: 'line' | 'text';
    required: boolean;
    hint: string | null;
    defaultValue: string;
  }>;
  sample: Readonly<Record<string, string>>;
};
