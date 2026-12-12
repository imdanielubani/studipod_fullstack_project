import { ConfigModule } from '@nestjs/config';
import { configurations } from './configuration';

const usesContainerEnvironment = ['staging', 'production'].includes(process.env.APP_ENV ?? '');

/**
 * Configuration for every process (API, WebSocket gateway and worker): all config
 * namespaces, global. In staging and production it comes only from the container
 * environment.
 */
export const RootConfigModule = ConfigModule.forRoot({
  isGlobal: true,
  cache: true,
  load: configurations,
  ignoreEnvFile: usesContainerEnvironment,
});
