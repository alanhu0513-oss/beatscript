export class Visualizer {
  constructor(canvas) {
    this.canvas = canvas;
    this.context = canvas.getContext('2d');
    this.analyser = null;
    this.frequencyData = null;
    this.waveformData = null;
    this.running = false;
    this.frame = null;
    this.width = 0;
    this.height = 0;
    this.peaks = [];
    this.loop = this.loop.bind(this);
    this.resize = this.resize.bind(this);

    this.resize();
    if (typeof ResizeObserver !== 'undefined') {
      this.observer = new ResizeObserver(this.resize);
      this.observer.observe(this.canvas);
    } else {
      window.addEventListener('resize', this.resize);
    }
  }

  setAnalyser(analyser) {
    this.analyser = analyser;
    if (analyser) {
      this.frequencyData = new Uint8Array(analyser.frequencyBinCount);
      this.waveformData = new Uint8Array(analyser.fftSize);
    } else {
      this.frequencyData = null;
      this.waveformData = null;
    }
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.frame = requestAnimationFrame(this.loop);
  }

  stop() {
    this.running = false;
    if (this.frame !== null) {
      cancelAnimationFrame(this.frame);
      this.frame = null;
    }
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    const width = Math.max(1, rect.width);
    const height = Math.max(1, rect.height);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pixelWidth = Math.round(width * dpr);
    const pixelHeight = Math.round(height * dpr);

    if (this.canvas.width !== pixelWidth || this.canvas.height !== pixelHeight) {
      this.canvas.width = pixelWidth;
      this.canvas.height = pixelHeight;
    }

    this.width = width;
    this.height = height;
    this.context.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  loop(time) {
    if (!this.running) return;
    this.draw(time);
    this.frame = requestAnimationFrame(this.loop);
  }

  draw(time) {
    const context = this.context;
    const width = this.width;
    const height = this.height;

    if (width <= 0 || height <= 0) return;

    context.clearRect(0, 0, width, height);
    this.drawGrid(context, width, height);

    if (this.analyser && this.frequencyData && this.waveformData) {
      this.analyser.getByteFrequencyData(this.frequencyData);
      this.analyser.getByteTimeDomainData(this.waveformData);
    }

    this.drawSpectrum(context, width, height, time);
    this.drawWaveform(context, width, height, time);
  }

  drawGrid(context, width, height) {
    context.save();
    context.strokeStyle = 'rgba(210, 232, 240, 0.055)';
    context.lineWidth = 1;

    for (let index = 1; index < 8; index += 1) {
      const x = (width / 8) * index;
      context.beginPath();
      context.moveTo(x, 0);
      context.lineTo(x, height);
      context.stroke();
    }

    for (let index = 1; index < 4; index += 1) {
      const y = (height / 4) * index;
      context.beginPath();
      context.moveTo(0, y);
      context.lineTo(width, y);
      context.stroke();
    }

    context.restore();
  }

  drawSpectrum(context, width, height, time) {
    const barCount = Math.max(28, Math.min(96, Math.floor(width / 9)));
    const gap = 2;
    const totalGap = gap * (barCount + 1);
    const barWidth = Math.max(1, (width - totalGap) / barCount);
    const base = height * 0.94;
    const maxHeight = height * 0.58;
    const data = this.frequencyData;
    const usableBins = data ? Math.max(1, Math.floor(data.length * 0.7)) : 0;
    const gradient = context.createLinearGradient(0, base - maxHeight, 0, base);
    gradient.addColorStop(0, 'rgba(255, 183, 74, 0.95)');
    gradient.addColorStop(0.32, 'rgba(185, 255, 61, 0.9)');
    gradient.addColorStop(1, 'rgba(93, 225, 230, 0.18)');

    if (this.peaks.length !== barCount) {
      this.peaks = new Array(barCount).fill(0);
    }

    for (let index = 0; index < barCount; index += 1) {
      let value = 0.03 + Math.sin(index * 0.55 + time * 0.0012) * 0.012;

      if (data) {
        const startRatio = (index / barCount) ** 1.55;
        const endRatio = ((index + 1) / barCount) ** 1.55;
        const startBin = Math.floor(startRatio * usableBins);
        const endBin = Math.max(startBin + 1, Math.floor(endRatio * usableBins));
        let sum = 0;
        for (let bin = startBin; bin < endBin && bin < usableBins; bin += 1) {
          sum += data[bin];
        }
        value = sum / Math.max(1, endBin - startBin) / 255;
      }

      const shaped = Math.pow(Math.max(0, value), 1.1);
      const barHeight = Math.max(2, shaped * maxHeight);
      const x = gap + index * (barWidth + gap);
      const y = base - barHeight;

      context.fillStyle = gradient;
      context.globalAlpha = data ? 0.9 : 0.32;
      context.fillRect(x, y, barWidth, barHeight);

      this.peaks[index] = Math.max(barHeight, this.peaks[index] * 0.94);
      context.globalAlpha = data ? 0.78 : 0.2;
      context.fillStyle = 'rgba(236, 255, 204, 0.9)';
      context.fillRect(x, base - this.peaks[index], barWidth, 1.5);
    }

    context.globalAlpha = 1;
    context.fillStyle = 'rgba(185, 255, 61, 0.35)';
    context.fillRect(0, base + 1, width, 1);
  }

  drawWaveform(context, width, height, time) {
    const center = height * 0.25;
    const amplitude = height * 0.15;
    const data = this.waveformData;
    const points = data ? data.length : 256;

    const gradient = context.createLinearGradient(0, center - amplitude, 0, center + amplitude);
    gradient.addColorStop(0, 'rgba(93, 225, 230, 0.12)');
    gradient.addColorStop(0.5, 'rgba(185, 255, 61, 0.24)');
    gradient.addColorStop(1, 'rgba(93, 225, 230, 0.12)');

    context.save();
    context.beginPath();
    context.moveTo(0, center);

    for (let index = 0; index < points; index += 1) {
      const x = (index / (points - 1)) * width;
      let value;

      if (data) {
        value = (data[index] - 128) / 128;
      } else {
        const phase = (index / points) * Math.PI * 6;
        const envelope = 0.35 + Math.sin(time * 0.0011) * 0.12;
        value = Math.sin(phase + time * 0.0016) * envelope;
      }

      context.lineTo(x, center + value * amplitude);
    }

    context.lineTo(width, center);
    context.lineTo(width, center + amplitude);
    context.lineTo(0, center + amplitude);
    context.closePath();
    context.fillStyle = gradient;
    context.fill();

    context.beginPath();
    for (let index = 0; index < points; index += 1) {
      const x = (index / (points - 1)) * width;
      let value;

      if (data) {
        value = (data[index] - 128) / 128;
      } else {
        const phase = (index / points) * Math.PI * 6;
        const envelope = 0.35 + Math.sin(time * 0.0011) * 0.12;
        value = Math.sin(phase + time * 0.0016) * envelope;
      }

      if (index === 0) {
        context.moveTo(x, center + value * amplitude);
      } else {
        context.lineTo(x, center + value * amplitude);
      }
    }

    context.strokeStyle = data ? 'rgba(206, 255, 133, 0.88)' : 'rgba(185, 255, 61, 0.5)';
    context.lineWidth = 1.5;
    context.shadowColor = 'rgba(185, 255, 61, 0.5)';
    context.shadowBlur = 10;
    context.stroke();
    context.restore();

    context.strokeStyle = 'rgba(210, 232, 240, 0.08)';
    context.lineWidth = 1;
    context.beginPath();
    context.moveTo(0, center);
    context.lineTo(width, center);
    context.stroke();
  }
}
