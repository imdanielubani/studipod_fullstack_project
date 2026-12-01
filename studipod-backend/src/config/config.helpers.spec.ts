import { readEnvironment } from './app.config';
import { parseDuration, readBool, readDuration, readInt, readList } from './config.helpers';

describe('config helpers', () => {
  const saved = { ...process.env };
  afterEach(() => {
    process.env = { ...saved };
  });

  it('parses durations in every supported unit', () => {
    expect(parseDuration('500ms')).toBe(500);
    expect(parseDuration('45s')).toBe(45_000);
    expect(parseDuration('10m')).toBe(600_000);
    expect(parseDuration('24h')).toBe(86_400_000);
    expect(parseDuration('30d')).toBe(2_592_000_000);
  });

  it('rejects durations without a unit or with an unknown unit', () => {
    expect(() => parseDuration('10')).toThrow('Invalid duration');
    expect(() => parseDuration('10w')).toThrow('Invalid duration');
    expect(() => parseDuration('')).toThrow('Invalid duration');
  });

  it('reads a duration from the environment, falling back when unset', () => {
    process.env.TEST_DURATION = '2h';
    expect(readDuration('TEST_DURATION', '1m')).toBe(7_200_000);
    delete process.env.TEST_DURATION;
    expect(readDuration('TEST_DURATION', '1m')).toBe(60_000);
  });

  it('reads integers and fails loudly on non-numbers', () => {
    process.env.TEST_INT = '42';
    expect(readInt('TEST_INT', 1)).toBe(42);
    process.env.TEST_INT = 'abc';
    expect(() => readInt('TEST_INT', 1)).toThrow('must be an integer');
    process.env.TEST_INT = ' ';
    expect(readInt('TEST_INT', 7)).toBe(7);
  });

  it('reads booleans and comma-separated lists', () => {
    process.env.TEST_BOOL = 'TRUE';
    expect(readBool('TEST_BOOL', false)).toBe(true);
    process.env.TEST_BOOL = '0';
    expect(readBool('TEST_BOOL', true)).toBe(false);
    process.env.TEST_LIST = ' a, b ,,c ';
    expect(readList('TEST_LIST')).toEqual(['a', 'b', 'c']);
  });
});

describe('APP_ENV', () => {
  const saved = process.env.APP_ENV;
  afterEach(() => {
    process.env.APP_ENV = saved;
  });

  it('is required and must be a known environment', () => {
    process.env.APP_ENV = 'staging';
    expect(readEnvironment()).toBe('staging');
    process.env.APP_ENV = '';
    expect(() => readEnvironment()).toThrow('APP_ENV must be one of');
    process.env.APP_ENV = 'prod';
    expect(() => readEnvironment()).toThrow('got "prod"');
  });
});
