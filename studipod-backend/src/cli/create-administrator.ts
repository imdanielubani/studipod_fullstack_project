import { Logger } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import { appConfig } from '../config/app.config';
import { authConfig } from '../config/auth.config';
import { PrismaService } from '../database/prisma.service';
import { AdminPasswordService } from '../modules/authentication/admin/admin-password.service';
import { parseInput } from './create-administrator.input';

const USAGE = `Creates an administrator and emails a one-time link to set their password.

Usage (after "pnpm build"):
  pnpm admin:create --email jane.doe@studipod.com --first-name Jane --last-name Doe [--role super-admin]

The role must already exist (super-admin is created automatically on start-up).`;

async function run(): Promise<void> {
  const logger = new Logger('create-administrator');
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn', 'log'],
  });
  try {
    const auth = app.get<ConfigType<typeof authConfig>>(authConfig.KEY);
    const settings = app.get<ConfigType<typeof appConfig>>(appConfig.KEY);
    const input = parseInput(process.argv.slice(2), auth.adminEmailDomain);
    const prisma = app.get(PrismaService);

    const role = await prisma.role.findUnique({ where: { key: input.role } });
    if (!role) throw new Error(`Role "${input.role}" does not exist`);
    if (await prisma.administrator.findUnique({ where: { email: input.email } })) {
      throw new Error(`An administrator with ${input.email} already exists`);
    }

    const administrator = await prisma.administrator.create({
      data: {
        email: input.email,
        firstName: input.firstName,
        lastName: input.lastName,
        roles: { create: { roleId: role.id } },
      },
    });
    const link = await app.get(AdminPasswordService).issueSetupLink(administrator.id);
    logger.log(`Created ${input.email} with role ${input.role}. A setup link was emailed.`);
    if (settings.environment === 'development') {
      logger.log(`Local setup link: ${link}`);
    }
  } finally {
    await app.close();
  }
}

if (require.main === module) {
  run().catch((error: unknown) => {
    new Logger('create-administrator').error(
      error instanceof Error ? error.message : String(error),
    );
    new Logger('create-administrator').log(USAGE);
    process.exitCode = 1;
  });
}
