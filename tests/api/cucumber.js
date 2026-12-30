const reportDir = process.env['REPORT_DIR'] || 'reports';

// Node.js runs the TypeScript files directly, there is no build.
export default {
  paths: ['features/**/*.feature'],
  import: ['support/**/*.ts', 'steps/**/*.ts'],
  parallel: 3,
  format: [
    './support/progress.ts',
    ['junit', `${reportDir}/api.xml`],
    ['html', `${reportDir}/api.html`],
  ],
  formatOptions: { junit: { suiteName: 'api' } },
};
