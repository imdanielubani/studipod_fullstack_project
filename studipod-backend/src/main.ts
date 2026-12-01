import type { ConfigType } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { AppModule } from './app.module';
import { configureApp, createFastifyAdapter } from './bootstrap';
import { appConfig } from './config/app.config';
import { readInt } from './config/config.helpers';

// Process entry point for the HTTP API.
async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    createFastifyAdapter(readInt('TRUST_PROXY_HOPS', 0)),
  );
  await configureApp(app);

  const settings = app.get<ConfigType<typeof appConfig>>(appConfig.KEY);
  await app.listen({ port: settings.port, host: settings.host });
}

void bootstrap();
