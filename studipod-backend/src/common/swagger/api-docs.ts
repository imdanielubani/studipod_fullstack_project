import { applyDecorators, type Type } from '@nestjs/common';
import {
  ApiExtraModels,
  ApiHeader,
  ApiProperty,
  ApiPropertyOptional,
  ApiResponse,
  getSchemaPath,
} from '@nestjs/swagger';

// OpenAPI building blocks for the response envelopes in docs/api/api-architecture.md.

export class ApiFieldErrorDoc {
  @ApiProperty({ example: 'email' })
  field!: string;

  @ApiProperty({ example: 'isEmail', description: 'The validation rule that failed.' })
  issue!: string;
}

export class ApiErrorDoc {
  @ApiProperty({ example: 'VALIDATION_FAILED', description: 'Stable code. Clients branch on it.' })
  code!: string;

  @ApiProperty({ example: 'Some fields are missing or invalid.' })
  message!: string;

  @ApiPropertyOptional({ type: [ApiFieldErrorDoc] })
  details?: ApiFieldErrorDoc[];

  @ApiPropertyOptional({
    type: 'object',
    additionalProperties: true,
    description: 'Structured context for the code, for example { "attemptsRemaining": 2 }.',
  })
  meta?: Record<string, unknown>;

  @ApiProperty({
    example: 'a3f1c2d4-5e6f-4a1b-9c8d-7e6f5a4b3c2d',
    description: 'The X-Request-Id of the request; quote it when reporting a problem.',
  })
  requestId!: string;
}

export class ApiErrorEnvelopeDoc {
  @ApiProperty({ type: ApiErrorDoc })
  error!: ApiErrorDoc;
}

/** One documented error: its HTTP status, code, and an example `meta`. */
export interface DocumentedError {
  readonly status: number;
  readonly code: string;
  readonly message: string;
  readonly when: string;
  readonly meta?: Readonly<Record<string, unknown>>;
}

const EXAMPLE_REQUEST_ID = 'a3f1c2d4-5e6f-4a1b-9c8d-7e6f5a4b3c2d';

/** A success response whose body is `{ "data": <model> }`. */
export function ApiDataResponse(status: number, model: Type<unknown>, description: string) {
  return applyDecorators(
    ApiExtraModels(model),
    ApiResponse({
      status,
      description,
      schema: {
        type: 'object',
        required: ['data'],
        properties: { data: { $ref: getSchemaPath(model) } },
      },
    }),
  );
}

/** A success response whose body is `{ "data": <one of the models> }`. */
export function ApiDataOneOfResponse(
  status: number,
  models: readonly Type<unknown>[],
  description: string,
) {
  return applyDecorators(
    ApiExtraModels(...models),
    ApiResponse({
      status,
      description,
      schema: {
        type: 'object',
        required: ['data'],
        properties: { data: { oneOf: models.map((model) => ({ $ref: getSchemaPath(model) })) } },
      },
    }),
  );
}

/** A success response whose body is `{ "data": [<model>, …] }`. */
export function ApiDataListResponse(status: number, model: Type<unknown>, description: string) {
  return applyDecorators(
    ApiExtraModels(model),
    ApiResponse({
      status,
      description,
      schema: {
        type: 'object',
        required: ['data'],
        properties: { data: { type: 'array', items: { $ref: getSchemaPath(model) } } },
      },
    }),
  );
}

/** Error responses grouped by status, each code shown as a named example. */
export function ApiErrorResponses(...errors: readonly DocumentedError[]) {
  const byStatus = new Map<number, DocumentedError[]>();
  for (const error of errors) {
    byStatus.set(error.status, [...(byStatus.get(error.status) ?? []), error]);
  }
  return applyDecorators(
    ...[...byStatus.entries()].map(([status, group]) =>
      ApiResponse({
        status,
        type: ApiErrorEnvelopeDoc,
        description: group.map((error) => `\`${error.code}\`: ${error.when}`).join('<br>'),
        examples: Object.fromEntries(
          group.map((error) => [
            error.code,
            {
              summary: error.when,
              value: {
                error: {
                  code: error.code,
                  message: error.message,
                  ...(error.meta ? { meta: error.meta } : {}),
                  requestId: EXAMPLE_REQUEST_ID,
                },
              },
            },
          ]),
        ),
      }),
    ),
  );
}

/** Headers a browser sends on cookie-authenticated routes (checked by TrustedOriginGuard). */
export function ApiTrustedOriginHeaders() {
  return applyDecorators(
    ApiHeader({
      name: 'Origin',
      required: true,
      description:
        'Must be an allowed origin (CORS_ALLOWED_ORIGINS). Browsers send it automatically.',
    }),
    ApiHeader({
      name: 'X-Request-Id',
      required: true,
      description:
        'Any request ID. Required here because it forces a CORS preflight (CSRF protection).',
    }),
  );
}
