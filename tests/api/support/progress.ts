import { ProgressFormatter, type IFormatterOptions } from '@cucumber/cucumber';

interface Envelope {
  testCaseStarted?: unknown;
  testRunHookFinished?: { result: { status: string; message?: string } };
  testRunFinished?: { success: boolean };
}

/**
 * The usual progress output, with two gaps closed: it shows why a BeforeAll or
 * AfterAll hook failed, and a run without any scenario fails, for example after
 * a typo in a tag filter. Cucumber itself would call that a success.
 */
export default class Progress extends ProgressFormatter {
  private nothingRan = false;

  constructor(options: IFormatterOptions) {
    super(options);
    let started = 0;
    const reasons = new Set<string>();
    options.eventBroadcaster.on('envelope', (envelope: Envelope) => {
      if (envelope.testCaseStarted) started += 1;
      const hook = envelope.testRunHookFinished?.result;
      if (hook?.status === 'FAILED') reasons.add(hook.message ?? 'A hook failed');
      if (envelope.testRunFinished) {
        this.nothingRan = envelope.testRunFinished.success && started === 0;
        // Every worker runs the hooks and may fail for the same reason.
        for (const reason of reasons) this.log(`\n${reason}\n`);
      }
    });
  }

  override async finished(): Promise<void> {
    await super.finished();
    if (this.nothingRan) throw new Error('No scenario ran: check the paths and the tag filter');
  }
}
