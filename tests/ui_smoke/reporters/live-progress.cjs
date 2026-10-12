const fs = require('node:fs');
const path = require('node:path');

function safeTitle(value) {
  return String(value || 'Unnamed test')
    .replace(/(password|token|cookie|authorization|patient\s*(?:id|code|name))\s*[:=]\s*\S+/gi, '$1=[REDACTED]')
    .slice(0, 200);
}

class ProgressState {
  constructor(now = () => new Date().toISOString()) {
    this.now = now;
    this.total = null;
    this.results = new Map();
    this.running = new Map();
    this.currentTest = undefined;
  }

  begin(total) { this.total = total; return this.snapshot(); }
  testBegin(test) {
    this.running.set(test.id, safeTitle(test.title));
    this.currentTest = safeTitle(test.title);
    return this.snapshot();
  }
  testEnd(test, result) {
    this.running.delete(test.id);
    const retryPending = ['failed', 'timedOut', 'interrupted'].includes(result.status)
      && Number(result.retry || 0) < Number(test.retries || 0);
    if (!retryPending) {
      const status = result.status === 'passed' ? 'passed'
        : result.status === 'skipped' ? 'skipped' : 'failed';
      this.results.set(test.id, status);
    }
    this.currentTest = [...this.running.values()].at(-1);
    return this.snapshot();
  }
  finish() {
    this.running.clear();
    this.currentTest = undefined;
    return this.snapshot();
  }
  snapshot() {
    const values = [...this.results.values()];
    const completed = values.length;
    return {
      total: this.total,
      completed,
      passed: values.filter(value => value === 'passed').length,
      failed: values.filter(value => value === 'failed').length,
      skipped: values.filter(value => value === 'skipped').length,
      running: this.running.size,
      ...(this.currentTest ? { currentTest: this.currentTest } : {}),
      ...(this.total === null ? {} : { percent: this.total === 0 ? 100 : Math.round((completed / this.total) * 100) }),
      lastUpdatedAt: this.now()
    };
  }
}

class LiveProgressReporter {
  constructor(options = {}) { this.outputFile = options.outputFile; this.state = new ProgressState(); }
  write(progress) {
    if (!this.outputFile) return;
    fs.mkdirSync(path.dirname(this.outputFile), { recursive: true });
    const temporary = `${this.outputFile}.${process.pid}.tmp`;
    fs.writeFileSync(temporary, JSON.stringify(progress), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(temporary, this.outputFile);
  }
  onBegin(_config, suite) { this.write(this.state.begin(suite.allTests().length)); }
  onTestBegin(test) { this.write(this.state.testBegin(test)); }
  onTestEnd(test, result) { this.write(this.state.testEnd(test, result)); }
  onEnd() { this.write(this.state.finish()); }
}

module.exports = LiveProgressReporter;
module.exports.ProgressState = ProgressState;
module.exports.safeTitle = safeTitle;
