// Jest configuration. Three projects keep the suites separately runnable:
//   pnpm test:unit | pnpm test:integration | pnpm test:e2e
//
// NestJS 12 ships ES modules only. The test scripts therefore run Jest with
// --experimental-vm-modules, which requires Node.js 24.9 or later.

/** @type {Partial<import('jest').Config>} */
const shared = {
  moduleFileExtensions: ['js', 'json', 'ts', 'tsx'],
  testEnvironment: 'node',
  transform: { '^.+\\.tsx?$': ['ts-jest', { tsconfig: '<rootDir>/tsconfig.json' }] },
  // The generated Prisma client imports its own .ts files with a ".js" suffix.
  moduleNameMapper: { '^(\\.{1,2}/.*)\\.js$': '$1' },
};

/** @type {import('jest').Config} */
const config = {
  rootDir: '.',
  collectCoverageFrom: [
    'src/**/*.{ts,tsx}',
    '!src/main.ts',
    '!src/cli/create-administrator.ts',
    '!src/cli/preview-emails.ts',
    '!src/cli/matching-explain.ts',
    '!src/cli/r2-cors.ts',
    '!src/**/*.module.ts',
    '!src/**/*.spec.ts',
    '!src/database/prisma/generated/**',
  ],
  coverageDirectory: 'coverage',
  coverageThreshold: {
    global: { branches: 80, functions: 80, lines: 80, statements: 80 },
  },
  projects: [
    {
      ...shared,
      displayName: 'unit',
      testMatch: ['<rootDir>/src/**/*.spec.ts', '<rootDir>/test/unit/**/*.spec.ts'],
    },
    {
      ...shared,
      displayName: 'integration',
      testMatch: ['<rootDir>/test/integration/**/*.spec.ts'],
    },
    {
      ...shared,
      displayName: 'e2e',
      testMatch: ['<rootDir>/test/e2e/**/*.e2e-spec.ts'],
      // Real PostgreSQL and Valkey: a separate "<db>_test" database and Valkey db 15.
      globalSetup: '<rootDir>/test/e2e/support/global-setup.ts',
      setupFiles: ['<rootDir>/test/e2e/support/setup-env.ts'],
      testTimeout: 30_000,
    },
  ],
};

export default config;
