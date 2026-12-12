import { NestFactory } from '@nestjs/core';
import { WorkerModule } from './queues/worker.module';

// Process entry point for the background worker (BullMQ, no HTTP).
async function bootstrap(): Promise<void> {
  const app = await NestFactory.createApplicationContext(WorkerModule);
  app.enableShutdownHooks();
}

void bootstrap();
