import { Controller, Get, HttpStatus, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiDataResponse, ApiErrorResponses } from '../../../common/swagger/api-docs';
import type { AuthenticatedAdministrator } from '../../authentication/admin/admin-session.service';
import {
  AdminAuthGuard,
  CurrentAdministrator,
  PermissionsGuard,
  RequirePermissions,
} from '../../authentication/admin/guards/admin-auth.guard';
import { ADMIN_CATALOGUE_DOC_ERRORS as E } from '../catalogue/admin-catalogue.docs';
import { AdminDashboardService, type DashboardView } from './admin-dashboard.service';
import { DashboardDoc } from './dto/admin-dashboard.responses';

const FORBIDDEN = {
  ...E.forbidden,
  when: 'Missing dashboard.view.',
  meta: { required: ['dashboard.view'] },
};

/** Admin dashboard › Overview. */
@ApiTags('Admin dashboard')
@ApiBearerAuth('accessToken')
@Controller({ path: 'admin/dashboard', version: '1' })
@UseGuards(AdminAuthGuard, PermissionsGuard)
export class AdminDashboardController {
  constructor(private readonly dashboard: AdminDashboardService) {}

  @Get()
  @RequirePermissions('dashboard.view')
  @ApiOperation({
    summary: 'Get the dashboard overview',
    description:
      'Counts and short lists read from real records at the time of the request: candidates (users.view), study sessions (bookings.view), support tickets (tickets.view) and recent administrator activity (audit.view). Parts the administrator’s role can’t open are left out of the response. Active subscriptions, monthly recurring revenue (US cents) and the 5 newest payments come from Stripe’s records (billing.view). Video is not recorded yet and comes back as `{ "tracked": false }` (video.view). The dashboard asks again every minute.',
  })
  @ApiDataResponse(HttpStatus.OK, DashboardDoc, 'The overview.')
  @ApiErrorResponses(E.unauthenticated, FORBIDDEN, E.rateLimited)
  overview(@CurrentAdministrator() admin: AuthenticatedAdministrator): Promise<DashboardView> {
    return this.dashboard.overview(admin);
  }
}
