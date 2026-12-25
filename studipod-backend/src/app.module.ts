import { Module } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR, APP_PIPE } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import type { Redis } from 'ioredis';
import { usesStrictRateLimit } from './common/decorators/strict-rate-limit.decorator';
import { ApiExceptionFilter } from './common/filters/api-exception.filter';
import { ResponseEnvelopeInterceptor } from './common/interceptors/response-envelope.interceptor';
import { createValidationPipe } from './common/pipes/create-validation-pipe';
import { appConfig } from './config/app.config';
import { RootConfigModule } from './config/root-config.module';
import { DatabaseModule } from './database/database.module';
import { GatewayModule } from './gateway/gateway.module';
import { AdminModule } from './modules/admin/admin.module';
import { AdminCatalogueModule } from './modules/admin/catalogue/admin-catalogue.module';
import { AdminDashboardModule } from './modules/admin/dashboard/admin-dashboard.module';
import { AdminEmailsModule } from './modules/admin/emails/admin-emails.module';
import { AdminBookingsModule } from './modules/admin/bookings/admin-bookings.module';
import { AdminGroupsModule } from './modules/admin/groups/admin-groups.module';
import { AdminBillingModule } from './modules/admin/billing/admin-billing.module';
import { AdminFeedModule } from './modules/admin/feed/admin-feed.module';
import { AdminModerationModule } from './modules/admin/moderation/admin-moderation.module';
import { AdminNotificationsModule } from './modules/admin/notifications/admin-notifications.module';
import { AdminMatchingModule } from './modules/admin/matching/admin-matching.module';
import { AdminUsersModule } from './modules/admin/users/admin-users.module';
import { AdminAuditLogsModule } from './modules/admin/audit-logs/admin-audit-logs.module';
import { AdminTeamModule } from './modules/admin/team/admin-team.module';
import { AdminSupportModule } from './modules/admin/support/admin-support.module';
import { AdminBellModule } from './modules/admin/bell/admin-bell.module';
import { AdminResourcesModule } from './modules/admin/resources/admin-resources.module';
import { AuthenticationModule } from './modules/authentication/authentication.module';
import { HealthModule } from './modules/health/health.module';
import { HelpModule } from './modules/help/help.module';
import { LegalModule } from './modules/legal/legal.module';
import { UsersModule } from './modules/users/users.module';
import { CalendarQueueModule } from './queues/producers/calendar.producer';
import { FeedMediaQueueModule } from './queues/producers/feed-media.producer';
import { QueuesModule } from './queues/producers/notifications.producer';
import { REDIS_CLIENT, RedisModule } from './shared/redis/redis.module';
import { RedisThrottlerStorage } from './shared/redis/redis-throttler.storage';
import { RealtimeModule } from './websocket/realtime-publisher';
const MS_PER_SECOND = 1000;

// Root module. Feature modules from src/modules are registered here as they are implemented.
@Module({
  imports: [
    RootConfigModule,
    DatabaseModule,
    RedisModule,
    // Live updates go out through Valkey to the WebSocket gateway; jobs go to the worker.
    RealtimeModule,
    QueuesModule,
    FeedMediaQueueModule,
    CalendarQueueModule,
    ThrottlerModule.forRootAsync({
      inject: [appConfig.KEY, REDIS_CLIENT],
      useFactory: (app: ConfigType<typeof appConfig>, redis: Redis) => ({
        throttlers: [
          {
            name: 'default',
            ttl: app.rateLimit.ttlSeconds * MS_PER_SECOND,
            limit: (context) =>
              usesStrictRateLimit(context) ? app.rateLimit.authMax : app.rateLimit.max,
          },
        ],
        storage: new RedisThrottlerStorage(redis),
      }),
    }),
    AdminModule,
    AdminCatalogueModule,
    AdminDashboardModule,
    AdminUsersModule,
    AdminEmailsModule,
    AdminMatchingModule,
    AdminBookingsModule,
    AdminGroupsModule,
    AdminModerationModule,
    AdminFeedModule,
    AdminBillingModule,
    AdminNotificationsModule,
    AdminAuditLogsModule,
    AdminTeamModule,
    AdminSupportModule,
    AdminBellModule,
    AdminResourcesModule,
    AuthenticationModule,
    GatewayModule,
    HealthModule,
    LegalModule,
    HelpModule,
    UsersModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_FILTER, useClass: ApiExceptionFilter },
    { provide: APP_INTERCEPTOR, useClass: ResponseEnvelopeInterceptor },
    { provide: APP_PIPE, useFactory: createValidationPipe },
  ],
})
export class AppModule {}
