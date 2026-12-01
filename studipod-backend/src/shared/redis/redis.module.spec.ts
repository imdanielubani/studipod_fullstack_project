import { EventEmitter } from 'node:events';
import type { Logger } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { attachConnectionLogging } from './redis.module';

describe('Valkey connection logging', () => {
  it('logs a lost connection once and its recovery', () => {
    const client = new EventEmitter();
    const logger = { error: jest.fn(), log: jest.fn() };
    attachConnectionLogging(client as unknown as Redis, logger as unknown as Logger);

    client.emit('ready');
    expect(logger.log).not.toHaveBeenCalled();

    const refused = Object.assign(new Error('connect ECONNREFUSED'), { code: 'ECONNREFUSED' });
    client.emit('error', refused);
    client.emit('error', refused);
    expect(logger.error).toHaveBeenCalledTimes(1);
    expect(logger.error).toHaveBeenCalledWith(
      'Connection lost (ECONNREFUSED); retrying in the background',
    );

    client.emit('ready');
    expect(logger.log).toHaveBeenCalledWith('Connection restored');
  });
});
