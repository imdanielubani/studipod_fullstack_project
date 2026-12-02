import {
  type CanActivate,
  createParamDecorator,
  type ExecutionContext,
  Injectable,
} from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import { readBearerToken } from '../../common/utils/refresh-cookie';
import { candidateUnauthenticated } from './candidate-auth.errors';
import { CandidateSessionService, type AuthenticatedCandidate } from './candidate-session.service';

type CandidateRequest = FastifyRequest & { candidate?: AuthenticatedCandidate };

/** The candidate authenticated by CandidateAuthGuard. */
export const CurrentCandidate = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthenticatedCandidate => {
    const candidate = context.switchToHttp().getRequest<CandidateRequest>().candidate;
    if (!candidate) throw candidateUnauthenticated();
    return candidate;
  },
);

/**
 * Candidate routes: a valid candidate-audience access token (`Authorization: Bearer`)
 * whose session is still active and whose account is not suspended. Admin tokens fail
 * here: different secret and audience.
 */
@Injectable()
export class CandidateAuthGuard implements CanActivate {
  constructor(private readonly sessions: CandidateSessionService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<CandidateRequest>();
    const token = readBearerToken(request);
    const candidate = token ? await this.sessions.authenticate(token) : null;
    if (!candidate) throw candidateUnauthenticated();
    request.candidate = candidate;
    return true;
  }
}
