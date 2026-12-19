import { HttpStatus } from '@nestjs/common';
import type { DocumentedError } from '../../../common/swagger/api-docs';
import { ADMIN_AUTH_DOC_ERRORS } from '../../authentication/admin/admin-auth.docs';
import { ADMIN_EMAILS_DOC_ERRORS } from '../emails/admin-emails.docs';
import { ADMIN_USERS_DOC_ERRORS } from '../users/admin-users.docs';
import { TEAM_ERROR_CODES as CODES } from './admin-team.constants';

export const ADMIN_TEAM_DOC_ERRORS = {
  validation: {
    status: HttpStatus.BAD_REQUEST,
    code: 'VALIDATION_FAILED',
    message: 'Some fields are missing or invalid.',
    when: 'A field is missing or too long, the email isn’t on the staff domain (`details[].field` is "email"), a permission isn’t in the catalogue, a status isn’t offered or the page is out of range.',
  },
  unauthenticated: ADMIN_EMAILS_DOC_ERRORS.unauthenticated,
  rateLimited: ADMIN_EMAILS_DOC_ERRORS.rateLimited,
  forbidden: {
    status: HttpStatus.FORBIDDEN,
    code: 'FORBIDDEN',
    message: 'You do not have permission to do this.',
    when: 'Missing admins.view (reading) or admins.manage (changes). `meta.required` lists them.',
    meta: { required: ['admins.manage'] },
  },
  administratorNotFound: {
    status: HttpStatus.NOT_FOUND,
    code: 'NOT_FOUND',
    message: 'We couldn’t find this administrator.',
    when: 'Unknown, malformed or removed administrator id.',
  },
  roleNotFound: {
    status: HttpStatus.NOT_FOUND,
    code: 'NOT_FOUND',
    message: 'We couldn’t find this role.',
    when: 'Unknown or malformed role id (also the role to move members to).',
  },
  notYourself: {
    status: HttpStatus.CONFLICT,
    code: CODES.notYourself,
    message: 'You can’t change your own access. Ask another administrator.',
    when: 'Changing your own role, suspending or removing yourself.',
  },
  lastSuperAdmin: {
    status: HttpStatus.CONFLICT,
    code: CODES.lastSuperAdmin,
    message:
      'StudiPod needs at least one active Super Admin. Make someone else a Super Admin first.',
    when: 'Suspending, removing or changing the role of the only active Super Admin.',
  },
  superAdminOnly: {
    status: HttpStatus.FORBIDDEN,
    code: CODES.superAdminOnly,
    message: 'Only a Super Admin can give or take away Super Admin access.',
    when: 'Someone who isn’t a Super Admin gives the Super Admin role or changes a Super Admin.',
  },
  permissionNotHeld: {
    status: HttpStatus.FORBIDDEN,
    code: CODES.permissionNotHeld,
    message: 'You can’t give permissions you don’t have yourself.',
    when: 'The role given (or the permissions added to a role) include some you don’t hold. `meta.permissions` lists them.',
    meta: { permissions: ['billing.view'] },
  },
  ownRole: {
    status: HttpStatus.CONFLICT,
    code: CODES.ownRole,
    message: 'You can’t change a role you hold. Ask another administrator.',
    when: 'Editing or deleting a role you hold.',
  },
  systemRole: {
    status: HttpStatus.CONFLICT,
    code: CODES.systemRole,
    message: 'Built-in roles can’t be changed or deleted.',
    when: 'Editing or deleting Super Admin.',
  },
  roleInUse: {
    status: HttpStatus.CONFLICT,
    code: CODES.roleInUse,
    message: '2 administrators have this role. Choose a role to move them to.',
    when: 'Deleting a role someone has without `reassignToRoleId` (or moving them to the same role). `meta.memberCount` says how many.',
    meta: { memberCount: 2 },
  },
  emailTaken: {
    status: HttpStatus.CONFLICT,
    code: CODES.emailTaken,
    message: 'This person is already an administrator.',
    when: 'Inviting an address that already has an account (a removed administrator can be invited again).',
  },
  roleNameTaken: {
    status: HttpStatus.CONFLICT,
    code: CODES.roleNameTaken,
    message: 'A role with this name already exists.',
    when: 'Another role has the same name (ignoring capitals).',
  },
  invalidState: {
    status: HttpStatus.CONFLICT,
    code: CODES.invalidState,
    message: 'This administrator is already suspended.',
    when: 'Suspending someone suspended, reactivating someone who isn’t, changing the role of someone suspended, giving the role they already have, suspending or removing someone still invited, or resending or withdrawing an accepted invitation.',
  },
  codeIncorrect: ADMIN_USERS_DOC_ERRORS.codeIncorrect,
  codeExpired: ADMIN_USERS_DOC_ERRORS.codeExpired,
  challengeExpired: ADMIN_USERS_DOC_ERRORS.challengeExpired,
  resendTooSoon: ADMIN_USERS_DOC_ERRORS.resendTooSoon,
  accountLocked: {
    ...ADMIN_AUTH_DOC_ERRORS.accountLocked,
    when: 'Too many wrong codes: the administrator is signed out everywhere and locked for 15 minutes.',
  },
  resetLinkInvalid: {
    ...ADMIN_AUTH_DOC_ERRORS.resetLinkInvalid,
    when: 'The invitation link is unknown, used, expired, withdrawn, newer link sent, or already accepted.',
  },
  passwordPolicy: ADMIN_AUTH_DOC_ERRORS.passwordPolicy,
} as const satisfies Record<string, DocumentedError>;
