import { Module } from '@nestjs/common';
import { AuthenticationModule } from '../../authentication/authentication.module';
import { AdminBellController } from './admin-bell.controller';
import { AdminBell } from './admin-bell.service';

/** The admin header bell: per-administrator notices any area can raise (AdminBell). */
@Module({
  imports: [AuthenticationModule],
  controllers: [AdminBellController],
  providers: [AdminBell],
  exports: [AdminBell],
})
export class AdminBellModule {}
