import { parseArgs } from 'node:util';
import { SUPER_ADMIN_ROLE } from '../modules/admin/permissions/permission-catalogue';

const MAX_NAME_LENGTH = 100;

export interface CreateAdministratorInput {
  readonly email: string;
  readonly firstName: string;
  readonly lastName: string;
  readonly role: string;
}

/** Validates the create-administrator command-line arguments. */
export function parseInput(
  argv: readonly string[],
  adminEmailDomain: string,
): CreateAdministratorInput {
  const { values } = parseArgs({
    args: [...argv],
    options: {
      email: { type: 'string' },
      'first-name': { type: 'string' },
      'last-name': { type: 'string' },
      role: { type: 'string', default: SUPER_ADMIN_ROLE.key },
    },
    strict: true,
  });
  const email = values.email?.trim().toLowerCase() ?? '';
  const firstName = values['first-name']?.trim() ?? '';
  const lastName = values['last-name']?.trim() ?? '';
  const role = values.role?.trim() ?? SUPER_ADMIN_ROLE.key;

  if (!/^[^\s@]+@[^\s@]+$/.test(email) || !email.endsWith(`@${adminEmailDomain}`)) {
    throw new Error(`--email must be an address on @${adminEmailDomain}`);
  }
  if (
    !firstName ||
    !lastName ||
    firstName.length > MAX_NAME_LENGTH ||
    lastName.length > MAX_NAME_LENGTH
  ) {
    throw new Error(
      `--first-name and --last-name are required (up to ${MAX_NAME_LENGTH} characters)`,
    );
  }
  return { email, firstName, lastName, role };
}
