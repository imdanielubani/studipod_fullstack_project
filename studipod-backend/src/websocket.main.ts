import type { ConfigType } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { appConfig } from './config/app.config';
import { RealtimeGatewayServer } from './websocket/gateways/realtime-gateway.server';
import { WebsocketModule } from './websocket/websocket.module';

// Process entry point for the Socket.IO gateway (WS_PORT, 3001 by default).
async function bootstrap(): Promise<void> {
  const app = await NestFactory.createApplicationContext(WebsocketModule);
  app.enableShutdownHooks();
  const settings = app.get<ConfigType<typeof appConfig>>(appConfig.KEY);
  await app.get(RealtimeGatewayServer).listen(settings.websocketPort, settings.host);
}

void bootstrap();
