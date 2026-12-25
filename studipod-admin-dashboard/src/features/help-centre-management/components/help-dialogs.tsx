'use client';

import { FilePlus2, FolderPlus, Pencil } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { TextField } from '@/components/ui/text-field';
import { notify } from '@/components/ui/toast';
import {
  SelectField,
  TextAreaField,
} from '@/features/examination-management/components/shared/controls';
import {
  DialogFrame,
  FormFooter,
} from '@/features/examination-management/components/shared/dialogs';

import { HELP_ICON_LABELS, HELP_LIMITS, type HelpTopic } from '../api/contract';
import { useCreateArticle, useCreateTopic, useUpdateTopic } from '../api/queries';
import { articleHref, notifyHelpFailure } from './help-ui';

const iconOptions = (icons: readonly string[]) =>
  icons.map((icon) => ({ value: icon, label: HELP_ICON_LABELS[icon] ?? icon }));

/** Add a topic, or change one (title, description, icon). */
export function TopicDialog({
  topic,
  icons,
  onClose,
}: {
  /** Null to add a new topic. */
  topic: HelpTopic | null;
  icons: readonly string[];
  onClose: () => void;
}) {
  const [title, setTitle] = useState(topic?.title ?? '');
  const [description, setDescription] = useState(topic?.description ?? '');
  const [icon, setIcon] = useState(topic?.icon ?? icons[0] ?? 'help');
  const [showErrors, setShowErrors] = useState(false);
  const create = useCreateTopic();
  const update = useUpdateTopic();
  const isPending = create.isPending || update.isPending;
  const titleError = title.trim() ? null : 'Enter a title.';

  const handleSubmit = () => {
    if (titleError) {
      setShowErrors(true);
      return;
    }
    const input = { title: title.trim(), description: description.trim(), icon };
    const onError = (error: unknown) =>
      notifyHelpFailure(topic ? 'We couldn’t save the topic' : 'We couldn’t add the topic', error);
    if (topic) {
      update.mutate(
        { id: topic.id, changes: input },
        {
          onSuccess: () => {
            notify.success({ title: 'Topic saved' });
            onClose();
          },
          onError,
        },
      );
      return;
    }
    create.mutate(input, {
      onSuccess: () => {
        notify.success({
          title: 'Topic added',
          description: 'Candidates see it once it has a published article.',
        });
        onClose();
      },
      onError,
    });
  };

  return (
    <DialogFrame
      open
      onClose={onClose}
      icon={topic ? Pencil : FolderPlus}
      title={topic ? 'Edit topic' : 'New topic'}
      description="Topics group articles on the Help page in the webapp."
      onSubmit={handleSubmit}
      footer={
        <FormFooter
          onCancel={onClose}
          submitLabel={topic ? 'Save topic' : 'Add topic'}
          pendingLabel="Saving…"
          isPending={isPending}
        />
      }
    >
      <div className="flex flex-col gap-4">
        <TextField
          label="Title"
          value={title}
          maxLength={HELP_LIMITS.topicTitleMax}
          error={showErrors ? titleError : undefined}
          onChange={(event) => setTitle(event.target.value)}
        />
        <TextAreaField
          label="Description (optional)"
          value={description}
          rows={2}
          maxLength={HELP_LIMITS.topicDescriptionMax}
          onChange={(event) => setDescription(event.target.value)}
        />
        <SelectField label="Icon" value={icon} options={iconOptions(icons)} onChange={setIcon} />
      </div>
    </DialogFrame>
  );
}

/** Start a new article as a draft, then open it in the editor. */
export function NewArticleDialog({
  topics,
  defaultTopicId,
  onClose,
}: {
  topics: readonly Pick<HelpTopic, 'id' | 'title'>[];
  defaultTopicId: string | null;
  onClose: () => void;
}) {
  const router = useRouter();
  const [topicId, setTopicId] = useState(defaultTopicId ?? topics[0]?.id ?? '');
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [showErrors, setShowErrors] = useState(false);
  const create = useCreateArticle();
  const titleError = title.trim() ? null : 'Enter a title.';
  const topicError = topicId ? null : 'Choose a topic.';

  const handleSubmit = () => {
    if (titleError || topicError) {
      setShowErrors(true);
      return;
    }
    create.mutate(
      { topicId, title: title.trim(), summary: summary.trim() },
      {
        onSuccess: (detail) => {
          notify.success({
            title: 'Draft started',
            description: 'Write the text, then publish it when it’s ready.',
          });
          router.push(articleHref(detail.id));
        },
        onError: (error) => notifyHelpFailure('We couldn’t start the article', error),
      },
    );
  };

  return (
    <DialogFrame
      open
      onClose={onClose}
      icon={FilePlus2}
      title="New article"
      description="It starts as a draft. Candidates see it once you publish it."
      onSubmit={handleSubmit}
      footer={
        <FormFooter
          onCancel={onClose}
          submitLabel="Start draft"
          pendingLabel="Starting…"
          isPending={create.isPending}
        />
      }
    >
      <div className="flex flex-col gap-4">
        <SelectField
          label="Topic"
          value={topicId}
          placeholder="Choose a topic"
          options={topics.map((topic) => ({ value: topic.id, label: topic.title }))}
          error={showErrors ? topicError : undefined}
          onChange={setTopicId}
        />
        <TextField
          label="Title"
          value={title}
          maxLength={HELP_LIMITS.articleTitleMax}
          error={showErrors ? titleError : undefined}
          onChange={(event) => setTitle(event.target.value)}
        />
        <TextAreaField
          label="Summary"
          helper="One line shown under the title in lists and search."
          value={summary}
          rows={2}
          maxLength={HELP_LIMITS.summaryMax}
          onChange={(event) => setSummary(event.target.value)}
        />
      </div>
    </DialogFrame>
  );
}
