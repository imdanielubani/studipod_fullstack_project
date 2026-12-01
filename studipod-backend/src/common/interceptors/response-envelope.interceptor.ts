import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  type NestInterceptor,
} from '@nestjs/common';
import { map, type Observable } from 'rxjs';

export interface DataEnvelope<T> {
  data: T;
}

/**
 * Wraps every successful handler result in `{ data }`.
 * Handlers that return nothing (204/202 responses) send an empty body.
 */
@Injectable()
export class ResponseEnvelopeInterceptor<T> implements NestInterceptor<
  T,
  DataEnvelope<T> | undefined
> {
  intercept(
    _context: ExecutionContext,
    next: CallHandler<T>,
  ): Observable<DataEnvelope<T> | undefined> {
    return next.handle().pipe(map((data) => (data === undefined ? undefined : { data })));
  }
}
