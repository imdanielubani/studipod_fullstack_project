import { Module } from '@nestjs/common';
import { AuthenticationModule } from '../../authentication/authentication.module';
import { AdminBellController } from './admin-bell.controller';
import { AdminAlerts } from './admin-alerts.service';
import { AdminBell } from './admin-bell.service';

/**
 * The admin header bell: per-administrator notices any area can raise (AdminBell), and the
 * notices and live sidebar counts for new tickets and reports (AdminAlerts).
 */
@Module({
  imports: [AuthenticationModule],
  controllers: [AdminBellController],
  providers: [AdminBell, AdminAlerts],
  exports: [AdminBell, AdminAlerts],
})
export class AdminBellModule {}
