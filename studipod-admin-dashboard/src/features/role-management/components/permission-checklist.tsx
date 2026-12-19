'use client';

import { Check, Minus } from 'lucide-react';
import { useEffect, useRef } from 'react';

import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

import type { PermissionGroup } from '../api/contract';
import { groupState, toggleGroup, togglePermission } from '../lib/catalogue';

const BOX =
  'grid size-[18px] shrink-0 place-items-center rounded-[5px] border transition-[background-color,border-color,transform] duration-150 ease-ui-out peer-focus-visible:shadow-focus peer-active:scale-95 motion-reduce:transition-none';

function Box({ state, disabled }: { state: 'all' | 'some' | 'none'; disabled: boolean }) {
  const on = state !== 'none';
  return (
    <span
      aria-hidden
      className={cn(
        BOX,
        on ? 'border-action bg-action text-on-brand' : 'border-line-strong bg-surface',
        disabled && 'opacity-60',
      )}
    >
      {state === 'all' ? <Check className="size-3.5" strokeWidth={3} /> : null}
      {state === 'some' ? <Minus className="size-3.5" strokeWidth={3} /> : null}
    </span>
  );
}

/** A native checkbox (for keyboards and screen readers) drawn as the design's box. */
function Checkbox({
  label,
  state,
  disabled,
  onToggle,
  className,
}: {
  label: string;
  state: 'all' | 'some' | 'none';
  disabled: boolean;
  onToggle: () => void;
  className?: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = state === 'some';
  }, [state]);
  return (
    <label className={cn('relative flex shrink-0', !disabled && 'cursor-pointer', className)}>
      <input
        ref={ref}
        type="checkbox"
        aria-label={label}
        className="peer sr-only"
        checked={state === 'all'}
        disabled={disabled}
        onChange={onToggle}
      />
      <Box state={state} disabled={disabled} />
    </label>
  );
}

/**
 * The permissions of a role, one card per console module. A module's box turns all of its
 * permissions on or off; sensitive permissions are marked. Read only for built-in roles and
 * for people who can't change this role.
 */
export function PermissionChecklist({
  groups,
  chosen,
  onChange,
  readOnly,
}: {
  groups: ReadonlyArray<PermissionGroup>;
  chosen: ReadonlySet<string>;
  onChange: (next: Set<string>) => void;
  readOnly: boolean;
}) {
  return (
    <div className="grid gap-3 md:grid-cols-2">
      {groups.map((group) => {
        const state = groupState(group, chosen);
        const count = group.permissions.filter((p) => chosen.has(p.key)).length;
        return (
          <fieldset
            key={group.key}
            className="flex min-w-0 flex-col rounded-lg border border-line bg-surface"
          >
            <legend className="sr-only">{group.label}</legend>
            <div className="flex items-center gap-3 border-b border-line bg-canvas px-4 py-3">
              <Checkbox
                label={`All ${group.label} permissions`}
                state={state}
                disabled={readOnly}
                onToggle={() => onChange(toggleGroup(group, chosen))}
              />
              <span className="min-w-0 flex-1 text-body-md font-semibold text-fg">
                {group.label}
              </span>
              <span className="text-caption text-fg-secondary">
                {count} of {group.permissions.length}
              </span>
            </div>
            <ul className="flex flex-col divide-y divide-line">
              {group.permissions.map((permission) => {
                const isOn = chosen.has(permission.key);
                return (
                  <li key={permission.key} className="flex items-start gap-3 px-4 py-3">
                    <Checkbox
                      label={permission.description}
                      state={isOn ? 'all' : 'none'}
                      disabled={readOnly}
                      onToggle={() => onChange(togglePermission(permission.key, chosen))}
                      className="mt-0.5"
                    />
                    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="text-body-sm text-fg">{permission.description}</span>
                      <code className="text-caption text-fg-tertiary">{permission.key}</code>
                    </div>
                    {permission.sensitive ? (
                      <Badge tone="warning" className="shrink-0">
                        Sensitive
                      </Badge>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </fieldset>
        );
      })}
    </div>
  );
}
