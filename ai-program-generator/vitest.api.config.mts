import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  resolve: {
    alias: { '@': fileURLToPath(new URL('.', import.meta.url)) },
  },
  test: {
    include: [
      'lib/admin/requireRoles.test.ts',
      'lib/admin/routeAuthorization.test.ts',
      'lib/admin/memberAccounts.test.ts',
      'lib/server/generationQuota.test.ts',
      'lib/server/generationFeedback.test.ts',
      'lib/server/operationsEmail.test.ts',
      'lib/server/exampleGenerationCron.test.ts',
      'lib/preview/route.test.ts',
    ],
    environment: 'node',
  },
});
