import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { RootConfigModule } from '../config/root-config.module';
import { DatabaseModule } from '../database/database.module';
import { CandidateSessionService } from '../gateway/candidate-auth/candidate-session.service';
import { AuthenticationModule } from '../modules/authentication/authentication.module';
import { MessagePresenceService } from '../modules/messaging/message-presence.service';
import { RedisModule } from '../shared/redis/redis.module';
import { RealtimeGatewayServer } from './gateways/realtime-gateway.server';
import { ChatPresence } from './presence';

/**
 * The WebSocket gateway process (src/websocket.main.ts): configuration, the database and
 * Valkey for checking access tokens, and the Socket.IO server. No HTTP API.
 */
@Module({
  imports: [
    RootConfigModule,
    DatabaseModule,
    RedisModule,
    JwtModule.register({}),
    AuthenticationModule,
  ],
  providers: [CandidateSessionService, ChatPresence, MessagePresenceService, RealtimeGatewayServer],
  exports: [RealtimeGatewayServer],
})
export class WebsocketModule {}
