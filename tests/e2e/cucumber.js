const reportDir = process.env['REPORT_DIR'] || 'reports';

// Node.js runs the TypeScript files directly, there is no build.
export default {
  paths: ['features/**/*.feature'],
  import: ['support/**/*.ts', 'steps/**/*.ts'],
  parallel: 2,
  format: [
    './support/progress.ts',
    ['junit', `${reportDir}/e2e.xml`],
    ['html', `${reportDir}/e2e.html`],
  ],
  formatOptions: { junit: { suiteName: 'e2e' } },
};
