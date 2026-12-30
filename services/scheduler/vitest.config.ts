import { join } from 'node:path';
import { defineConfig } from 'vitest/config';

const reportDir = process.env['REPORT_DIR'] ?? 'reports';

export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    reporters: ['default', 'junit'],
    outputFile: { junit: join(reportDir, 'unit.xml') },
  },
});
