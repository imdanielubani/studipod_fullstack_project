'use client';

import { Lock, Save, SearchX, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { PageContent, PageHeader } from '@/components/layout/page-header';
import { EmptyState } from '@/components/shared/empty-state';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { TextField } from '@/components/ui/text-field';
import { notify } from '@/components/ui/toast';
import {
  LoadErrorState,
  NoTeamAccess,
  ROLES_CRUMB,
  STATE_BOX,
  SettingsCard,
  roleHref,
} from '@/features/administrator-management/components/team-ui';
import { rejectedFields, teamProblem } from '@/features/administrator-management/lib/errors';
import { formatCount, plural } from '@/features/administrator-management/lib/format';
import { useTeamPermissions } from '@/features/administrator-management/lib/permissions';
import { notifyRequestFailure } from '@/features/authentication/lib/feedback';
import { TextAreaField } from '@/features/examination-management/components/shared/controls';
import { isApiError } from '@/services/http/api-error';

import {
  ROLE_LIMITS,
  type PermissionGroup,
  type RoleDetail,
  type RoleInput,
} from '../api/contract';
import { useCreateRole, usePermissionCatalogue, useRole } from '../api/queries';
import { DeleteRoleDialog } from './delete-role-dialog';
import { PermissionChecklist } from './permission-checklist';
import { RoleMembersCard } from './role-members-card';
import { SaveRoleDialog } from './save-role-dialog';

const BACK = { href: ROLES_CRUMB.href, label: ROLES_CRUMB.label };
const CRUMBS = [{ label: 'Admin & Security' }, ROLES_CRUMB];

type Errors = { name?: string; description?: string; permissions?: string };

/** Client checks before the API: name length, description length, at least one permission. */
export function checkRole(input: RoleInput): Errors {
  const errors: Errors = {};
  const name = input.name.trim();
  if (name.length < ROLE_LIMITS.nameMin)
    errors.name = 'Give the role a name (2 characters or more).';
  else if (name.length > ROLE_LIMITS.nameMax) errors.name = 'Use 60 characters or fewer.';
  if (input.description.trim().length > ROLE_LIMITS.description) {
    errors.description = 'Use 300 characters or fewer.';
  }
  if (input.permissions.length === 0) errors.permissions = 'Choose at least one permission.';
  return errors;
}

/** Why the form is read only, or null when it can be changed. */
function readOnlyReason(role: RoleDetail | null, canManage: boolean): string | null {
  if (!canManage) return 'Changing roles needs the admins.manage permission.';
  if (!role) return null;
  if (role.isSystem)
    return 'Built-in roles can’t be changed. Super Admin always has every permission.';
  if (role.isYours) return 'You hold this role, so another administrator has to change it.';
  if (!role.can.edit) return 'You can’t change this role.';
  return null;
}

/** Roles & permissions › New role. */
export function NewRolePage() {
  return <RoleEditorPage id={null} />;
}

/** Roles & permissions › a role (or a new one when `id` is null). */
export function RoleEditorPage({ id }: { id: string | null }) {
  const { canView, canManage } = useTeamPermissions();
  const role = useRole(id ?? '', canView && id !== null);
  const catalogue = usePermissionCatalogue(canView);
  const title = id === null ? 'New role' : (role.data?.name ?? 'Role');

  let body;
  if (!canView || (id === null && !canManage)) {
    body = <NoTeamAccess />;
  } else if ((id !== null && role.isPending) || catalogue.isPending) {
    body = <EditorSkeleton />;
  } else if (id !== null && role.isError) {
    body =
      isApiError(role.error) && role.error.status === 404 ? (
        <div className={STATE_BOX}>
          <EmptyState
            icon={SearchX}
            title="We couldn’t find this role"
            description="It may have been deleted."
            actions={
              <Link href="/roles-permissions" className={buttonVariants({ variant: 'secondary' })}>
                Back to roles
              </Link>
            }
          />
        </div>
      ) : (
        <LoadErrorState
          title="We couldn’t load this role"
          error={role.error}
          onRetry={() => void role.refetch()}
          isRetrying={role.isFetching}
        />
      );
  } else if (catalogue.isError) {
    body = (
      <LoadErrorState
        title="We couldn’t load the permissions"
        error={catalogue.error}
        onRetry={() => void catalogue.refetch()}
        isRetrying={catalogue.isFetching}
      />
    );
  } else {
    const detail = role.data ?? null;
    // A new key starts the form again from the saved role after every save.
    body = (
      <RoleForm
        key={detail ? `${detail.id}-${detail.updatedAt}` : 'new'}
        role={detail}
        groups={catalogue.data.groups}
        readOnly={readOnlyReason(detail, canManage)}
      />
    );
  }

  return (
    <>
      <PageHeader
        title={title}
        badge={
          role.data?.isSystem ? (
            <Badge tone="brand" className="max-md:hidden">
              Built in
            </Badge>
          ) : undefined
        }
        description={
          id === null
            ? 'Choose a name and exactly the permissions this role needs.'
            : (role.data?.description ?? undefined)
        }
        breadcrumb={[...CRUMBS, { label: title }]}
        back={BACK}
        stats={
          role.data
            ? [
                { label: 'Members', value: formatCount(role.data.memberCount) },
                { label: 'Permissions', value: formatCount(role.data.permissionCount) },
                { label: 'Sensitive', value: formatCount(role.data.sensitivePermissionCount) },
              ]
            : undefined
        }
        showStatsOnPhone={false}
      />
      <PageContent className="pt-4 md:pt-0">{body}</PageContent>
    </>
  );
}

function RoleForm({
  role,
  groups,
  readOnly,
}: {
  role: RoleDetail | null;
  groups: ReadonlyArray<PermissionGroup>;
  readOnly: string | null;
}) {
  const router = useRouter();
  const create = useCreateRole();
  const [name, setName] = useState(role?.name ?? '');
  const [description, setDescription] = useState(role?.description ?? '');
  const [chosen, setChosen] = useState<ReadonlySet<string>>(() => new Set(role?.permissions ?? []));
  const [errors, setErrors] = useState<Errors>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [dialog, setDialog] = useState<'save' | 'delete' | null>(null);
  const isReadOnly = readOnly !== null;

  const input: RoleInput = {
    name: name.trim(),
    description: description.trim(),
    permissions: [...chosen].sort(),
  };
  const before = new Set(role?.permissions ?? []);
  const added = input.permissions.filter((key) => !before.has(key)).length;
  const removed = [...before].filter((key) => !chosen.has(key)).length;
  const isDirty =
    role === null ||
    added > 0 ||
    removed > 0 ||
    input.name !== role.name ||
    input.description !== (role.description ?? '');

  const handleApiError = (error: unknown) => {
    const fields = rejectedFields(error);
    if (fields.size > 0) {
      setErrors({
        ...(fields.has('name') ? { name: 'Check the name.' } : {}),
        ...(fields.has('description') ? { description: 'Check the description.' } : {}),
        ...(fields.has('permissions') ? { permissions: 'Check the permissions.' } : {}),
      });
      return;
    }
    const message = teamProblem(error);
    if (message) return setProblem(message);
    notifyRequestFailure(error);
  };

  const save = () => {
    const found = checkRole(input);
    setErrors(found);
    setProblem(null);
    if (Object.keys(found).length > 0) return;
    if (role) {
      setDialog('save');
      return;
    }
    create.mutate(input, {
      onSuccess: (created) => {
        notify.success({
          id: 'team-role-created',
          title: `${created.name} was created`,
          description: 'Give it to someone from Admin users.',
        });
        router.replace(roleHref(created.id));
      },
      onError: handleApiError,
    });
  };

  return (
    <div className="flex flex-col gap-5">
      {readOnly ? (
        <Alert tone="info" title="Read only">
          {readOnly}
        </Alert>
      ) : null}
      {problem ? <Alert tone="warning" title={problem} /> : null}
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="flex min-w-0 flex-col gap-5">
          <SettingsCard title="Details" index={0}>
            <TextField
              label="Role name"
              value={name}
              maxLength={ROLE_LIMITS.nameMax}
              onChange={(event) => {
                setName(event.target.value);
                setErrors((current) => ({ ...current, name: undefined }));
              }}
              error={errors.name}
              disabled={isReadOnly}
              placeholder="For example Support Lead"
            />
            <TextAreaField
              label="Description (optional)"
              value={description}
              maxLength={ROLE_LIMITS.description}
              onChange={(event) => setDescription(event.target.value)}
              error={errors.description}
              helper="What people with this role look after."
              disabled={isReadOnly}
              className="[&_textarea]:h-20"
            />
          </SettingsCard>
          <SettingsCard
            title="Permissions"
            subtitle={`${plural(chosen.size, 'permission')} chosen. Sensitive ones can change data or show private information.`}
            index={1}
          >
            {errors.permissions ? (
              <p role="alert" className="text-body-sm text-danger-fg">
                {errors.permissions}
              </p>
            ) : null}
            <PermissionChecklist
              groups={groups}
              chosen={chosen}
              readOnly={isReadOnly}
              onChange={(next) => {
                setChosen(next);
                setErrors((current) => ({ ...current, permissions: undefined }));
              }}
            />
          </SettingsCard>
        </div>
        <div className="flex min-w-0 flex-col gap-5 xl:sticky xl:top-5">
          {!isReadOnly ? (
            <SettingsCard title={role ? 'Save changes' : 'Create role'} index={1}>
              <p className="text-body-sm text-fg-secondary">
                {role
                  ? 'Saving asks for a reason and a code we email you. People with this role get the change on their next click.'
                  : 'A new role has no members. Give it to someone from Admin users.'}
              </p>
              <div className="flex flex-wrap gap-2 [&>*]:flex-1">
                <Button
                  onClick={save}
                  disabled={!isDirty}
                  isLoading={create.isPending}
                  loadingLabel="Creating…"
                >
                  <Save aria-hidden className="size-4" />
                  {role ? 'Save changes' : 'Create role'}
                </Button>
                {role?.can.delete ? (
                  <Button variant="danger" onClick={() => setDialog('delete')}>
                    <Trash2 aria-hidden className="size-4" />
                    Delete role
                  </Button>
                ) : null}
              </div>
            </SettingsCard>
          ) : (
            <SettingsCard title="Changes" index={1}>
              <p className="flex items-start gap-2 text-body-sm text-fg-secondary">
                <Lock aria-hidden className="mt-0.5 size-4 shrink-0" />
                {readOnly}
              </p>
            </SettingsCard>
          )}
          {role ? <RoleMembersCard roleId={role.id} index={2} /> : null}
        </div>
      </div>

      {role && dialog === 'save' ? (
        <SaveRoleDialog
          role={role}
          input={input}
          added={added}
          removed={removed}
          onClose={() => setDialog(null)}
          onSaved={() => setProblem(null)}
        />
      ) : null}
      {role && dialog === 'delete' ? (
        <DeleteRoleDialog
          role={role}
          onClose={() => setDialog(null)}
          onDeleted={() => router.replace(ROLES_CRUMB.href as '/roles-permissions')}
        />
      ) : null}
    </div>
  );
}

function EditorSkeleton() {
  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_380px]" aria-busy>
      <p role="status" className="sr-only">
        Loading the role…
      </p>
      {[0, 1].map((column) => (
        <div
          key={column}
          className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-6 shadow-elevation-sm"
        >
          <Skeleton className="h-5 w-40" />
          {[0, 1, 2, 3].map((row) => (
            <Skeleton key={row} className="h-4 w-full" />
          ))}
        </div>
      ))}
    </div>
  );
}
