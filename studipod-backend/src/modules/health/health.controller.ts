import { Controller, Get, Header, HttpStatus } from '@nestjs/common';
import { ApiOperation, ApiProperty, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { ApiDataResponse, ApiErrorResponses } from '../../common/swagger/api-docs';
import {
  HealthService,
  READINESS_TIMEOUT_MS,
  type LivenessView,
  type ReadinessView,
} from './health.service';

class LivenessDoc {
  @ApiProperty({ example: 'ok', enum: ['ok'] })
  status!: 'ok';
}

class DependencyChecksDoc {
  @ApiProperty({ example: 'up', enum: ['up', 'down'], description: 'PostgreSQL' })
  database!: 'up' | 'down';

  @ApiProperty({ example: 'up', enum: ['up', 'down'] })
  valkey!: 'up' | 'down';
}

class ReadinessDoc {
  @ApiProperty({ example: 'ok', enum: ['ok'] })
  status!: 'ok';

  @ApiProperty({ type: DependencyChecksDoc })
  checks!: DependencyChecksDoc;
}

/**
 * Probes for Docker, Dokploy and uptime monitors. Not rate limited, no
 * authentication, and no internal details in the responses.
 */
@ApiTags('Health')
@Controller({ path: 'health', version: '1' })
@SkipThrottle()
export class HealthController {
  constructor(private readonly health: HealthService) {}

  @Get('live')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Liveness: the API process is running',
    description: 'Does not touch PostgreSQL or Valkey. Use it for container restarts.',
  })
  @ApiDataResponse(HttpStatus.OK, LivenessDoc, 'The process is up.')
  live(): LivenessView {
    return this.health.live();
  }

  @Get('ready')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Readiness: the API can serve requests',
    description: `PostgreSQL and Valkey must each answer within ${READINESS_TIMEOUT_MS} ms. Use it for load balancers and uptime monitoring.`,
  })
  @ApiDataResponse(HttpStatus.OK, ReadinessDoc, 'Ready: every dependency answered.')
  @ApiErrorResponses({
    status: HttpStatus.SERVICE_UNAVAILABLE,
    code: 'SERVICE_UNAVAILABLE',
    message: 'The service is temporarily unavailable.',
    when: 'PostgreSQL or Valkey did not answer in time.',
    meta: { checks: { database: 'up', valkey: 'down' } },
  })
  ready(): Promise<ReadinessView> {
    return this.health.ready();
  }
}
