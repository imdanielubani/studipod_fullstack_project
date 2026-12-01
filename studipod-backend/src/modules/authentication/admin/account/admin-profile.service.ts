import { Injectable } from '@nestjs/common';
import { maskPhone } from '../../../../common/utils/client-device';
import type { RequestContext } from '../../../../common/utils/request-context';
import { PrismaService } from '../../../../database/prisma.service';
import { ObjectStorage } from '../../../../integrations/cloudflare-r2/object-storage';
import {
  AdministratorsService,
  type AdministratorWithAccess,
} from '../../../admin/administrators/administrators.service';
import { AuditLogService, AuditOutcome } from '../../../admin/audit-logs/audit-log.service';
import {
  SENSITIVE_PERMISSION_KEYS,
  type PermissionKey,
} from '../../../admin/permissions/permission-catalogue';
import type { AuthenticatedAdministrator } from '../admin-session.service';
import { unauthenticated } from '../admin-auth.errors';
import { ADMIN_ACCOUNT_AUDIT, ADMIN_ACCOUNT_RULES } from './admin-account.constants';

/** The `Profile` object of the admin account contract. */
export interface AccountProfileView {
  readonly id: string;
  readonly email: string;
  readonly firstName: string;
  readonly lastName: string;
  readonly displayName: string | null;
  readonly jobTitle: string | null;
  readonly phoneMasked: string | null;
  /** Public URL of the profile photo, or null to show initials. */
  readonly photoUrl: string | null;
  readonly status: string;
  readonly roles: readonly string[];
  readonly permissionCount: number;
  readonly sensitivePermissionCount: number;
  readonly memberSince: string;
  readonly timeZone: string;
  readonly lastSignIn: { readonly at: string; readonly location: string | null } | null;
  readonly password: { readonly lastChangedAt: string; readonly maxAgeDays: number };
}

/** Fields the administrator may change. `undefined` keeps the saved value; `null` removes it. */
export interface ProfileUpdate {
  readonly firstName: string;
  readonly lastName: string;
  readonly displayName?: string | null | undefined;
  readonly jobTitle?: string | null | undefined;
  readonly phone?: string | null | undefined;
}

const OPTIONAL_FIELDS = ['displayName', 'jobTitle', 'phone'] as const;

/** My profile: the signed-in administrator's own details. */
@Injectable()
export class AdminProfileService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly administrators: AdministratorsService,
    private readonly audit: AuditLogService,
    private readonly storage: ObjectStorage,
  ) {}

  async getProfile(current: AuthenticatedAdministrator): Promise<AccountProfileView> {
    return this.view(await this.load(current.id), current.sessionId);
  }

  async updateProfile(
    current: AuthenticatedAdministrator,
    update: ProfileUpdate,
    context: RequestContext,
  ): Promise<AccountProfileView> {
    const before = await this.load(current.id);
    const data = {
      firstName: update.firstName,
      lastName: update.lastName,
      ...Object.fromEntries(
        OPTIONAL_FIELDS.filter((field) => update[field] !== undefined).map((field) => [
          field,
          update[field],
        ]),
      ),
    };
    const changed = Object.entries(data)
      .filter(([field, value]) => before.account[field as keyof typeof data] !== value)
      .map(([field]) => field);

    if (changed.length > 0) {
      await this.prisma.administrator.update({ where: { id: current.id }, data });
      await this.audit.record({
        action: ADMIN_ACCOUNT_AUDIT.profileUpdated,
        outcome: AuditOutcome.SUCCESS,
        administratorId: current.id,
        email: current.email,
        context,
        // Field names only: names and phone numbers stay out of the audit log.
        metadata: { fields: changed },
      });
    }
    return this.getProfile(current);
  }

  private async load(administratorId: string): Promise<AdministratorWithAccess> {
    const administrator = await this.administrators.findById(administratorId);
    if (!administrator) throw unauthenticated();
    return administrator;
  }

  private async view(
    { account, roles, permissions }: AdministratorWithAccess,
    currentSessionId: string,
  ): Promise<AccountProfileView> {
    const current = await this.prisma.adminSession.findUnique({
      where: { id: currentSessionId },
      select: { createdAt: true },
    });
    const previous = current
      ? await this.prisma.adminSession.findFirst({
          where: { administratorId: account.id, createdAt: { lt: current.createdAt } },
          orderBy: { createdAt: 'desc' },
          select: { createdAt: true, location: true },
        })
      : null;

    return {
      id: account.id,
      email: account.email,
      firstName: account.firstName,
      lastName: account.lastName,
      displayName: account.displayName,
      jobTitle: account.jobTitle,
      phoneMasked: maskPhone(account.phone),
      photoUrl: this.storage.publicUrlOrNull(account.photoKey),
      status: account.status,
      roles,
      permissionCount: permissions.length,
      sensitivePermissionCount: permissions.filter((key) =>
        SENSITIVE_PERMISSION_KEYS.has(key as PermissionKey),
      ).length,
      memberSince: account.createdAt.toISOString(),
      timeZone: account.timeZone,
      lastSignIn: previous
        ? { at: previous.createdAt.toISOString(), location: previous.location }
        : null,
      password: {
        lastChangedAt: (account.passwordChangedAt ?? account.createdAt).toISOString(),
        maxAgeDays: ADMIN_ACCOUNT_RULES.passwordMaxAgeDays,
      },
    };
  }
}
