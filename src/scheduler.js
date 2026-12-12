export function getStepDuration(tempo) {
  return 60 / tempo / 4;
}

export function getSwingOffset(step, stepDuration) {
  if (!step || step.stepInBar % 2 === 0) return 0;
  return stepDuration * (step.swing || 0) * 0.34;
}

export class Scheduler {
  constructor(options) {
    this.context = options.context;
    this.synth = options.synth;
    this.onStateChange = options.onStateChange || null;
    this.lookahead = options.lookahead ?? 0.15;
    this.intervalMs = options.intervalMs ?? 25;
    this.program = null;
    this.timer = null;
    this.playing = false;
    this.stepIndex = 0;
    this.nextStepTime = 0;
    this.startTime = 0;
    this.stepDuration = 0;
    this.totalSteps = 0;
  }

  start(program) {
    this.stop({ notify: false });
    this.program = program;
    this.stepDuration = getStepDuration(program.tempo);
    this.totalSteps = program.totalSteps;
    this.stepIndex = 0;
    this.startTime = this.context.currentTime + 0.08;
    this.nextStepTime = this.startTime;
    this.playing = true;

    this.synth.setTempo(program.tempo);
    this.synth.resetMixer(this.startTime);
    this.synth.setGate(true, this.startTime);
    this.tick();
    this.timer = setInterval(() => this.tick(), this.intervalMs);
    if (this.onStateChange) this.onStateChange(true);
  }

  stop(options = {}) {
    const notify = options.notify !== false;
    const wasPlaying = this.playing;

    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }

    this.playing = false;
    if (this.synth) {
      this.synth.setGate(false, this.context.currentTime);
    }

    if (notify && wasPlaying && this.onStateChange) {
      this.onStateChange(false);
    }
  }

  tick() {
    if (!this.playing || !this.program) return;

    const horizon = this.context.currentTime + this.lookahead;

    while (this.playing && this.nextStepTime < horizon) {
      const step = this.program.steps[this.stepIndex];
      const when = this.nextStepTime + getSwingOffset(step, this.stepDuration);

      if (step.stepInBar === 0) {
        this.synth.setDistortion(step.distortion, when);
        this.synth.applyMix(step.mix, when);
        this.synth.applySends(step.sends, when);
        this.synth.setFx(step.fx, when);
      }

      for (const trigger of step.triggers) {
        const notes = trigger.notes && trigger.notes.length ? trigger.notes : trigger.note;
        this.synth.trigger(
          trigger.instrument,
          notes,
          when,
          this.stepDuration * (trigger.durationSteps || 1),
          trigger.velocity,
        );
      }

      this.nextStepTime += this.stepDuration;
      this.stepIndex = (this.stepIndex + 1) % this.totalSteps;
    }
  }

  getPlayhead() {
    if (!this.playing || !this.program) return null;

    const elapsed = Math.max(0, this.context.currentTime - this.startTime);
    const absoluteStep = Math.floor(elapsed / this.stepDuration);
    const stepIndex = absoluteStep % this.totalSteps;
    const step = this.program.steps[stepIndex];

    return {
      ...step,
      stepIndex,
      absoluteStep,
      loop: Math.floor(absoluteStep / this.totalSteps),
      barNumber: step.barIndex + 1,
      totalBars: this.program.totalBars,
      totalSteps: this.totalSteps,
      tempo: this.program.tempo,
      progress: stepIndex / this.totalSteps,
      elapsed,
    };
  }
}
