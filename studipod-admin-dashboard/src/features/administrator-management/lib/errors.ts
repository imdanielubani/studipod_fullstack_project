import { isApiError } from '@/services/http/api-error';

import { TEAM_ERROR_CODES as CODES } from '../api/contract';

/** Friendly words for the team guard rails, or null when the error isn't one of them. */
export function teamProblem(error: unknown): string | null {
  if (!isApiError(error)) return null;
  switch (error.code) {
    case CODES.notYourself:
      return 'You can’t change your own access. Ask another administrator.';
    case CODES.lastSuperAdmin:
      return 'There must always be at least one active Super Admin. Make someone else a Super Admin first.';
    case CODES.superAdminOnly:
      return 'Only a Super Admin can give or take away Super Admin, or change a Super Admin’s access.';
    case CODES.permissionNotHeld: {
      const missing = Array.isArray(error.meta.permissions)
        ? error.meta.permissions.filter((p): p is string => typeof p === 'string')
        : [];
      return missing.length > 0
        ? `You can’t give permissions you don’t have: ${missing.join(', ')}.`
        : 'You can’t give permissions you don’t have.';
    }
    case CODES.ownRole:
      return 'You can’t edit a role you hold. Ask another administrator.';
    case CODES.systemRole:
      return 'Built-in roles can’t be edited or deleted.';
    case CODES.roleInUse:
      return 'This role still has members. Choose a role to move them to.';
    case CODES.emailTaken:
      return 'This person is already an administrator.';
    case CODES.roleNameTaken:
      return 'A role with this name already exists. Choose another name.';
    case CODES.invalidState:
      return 'This changed since the page loaded. Close this and check again.';
    case CODES.notFound:
      return 'This no longer exists. Close this and refresh the page.';
    case CODES.forbidden:
      return 'You don’t have permission to do this.';
    default:
      return null;
  }
}

/** The fields the API rejected, by name ("email", "reason"…). */
export function rejectedFields(error: unknown): ReadonlySet<string> {
  if (!isApiError(error) || error.code !== CODES.validation) return new Set();
  return new Set(error.fieldErrors.map((item) => item.field));
}
