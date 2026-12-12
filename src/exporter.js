import { SynthEngine } from './synth.js';
import { getStepDuration, getSwingOffset } from './scheduler.js';

function writeString(view, offset, value) {
  for (let index = 0; index < value.length; index += 1) {
    view.setUint8(offset + index, value.charCodeAt(index));
  }
}

export function audioBufferToWav(audioBuffer) {
  const channels = audioBuffer.numberOfChannels;
  const frames = audioBuffer.length;
  const sampleRate = audioBuffer.sampleRate;
  const bytesPerSample = 2;
  const blockAlign = channels * bytesPerSample;
  const dataSize = frames * blockAlign;
  const arrayBuffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(arrayBuffer);

  writeString(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeString(view, 8, 'WAVE');
  writeString(view, 12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeString(view, 36, 'data');
  view.setUint32(40, dataSize, true);

  const channelData = [];
  for (let channel = 0; channel < channels; channel += 1) {
    channelData.push(audioBuffer.getChannelData(channel));
  }

  let offset = 44;
  for (let frame = 0; frame < frames; frame += 1) {
    for (let channel = 0; channel < channels; channel += 1) {
      const sample = Math.max(-1, Math.min(1, channelData[channel][frame]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([arrayBuffer], { type: 'audio/wav' });
}

export async function exportWav(program, options = {}) {
  if (!program || !Array.isArray(program.steps) || program.steps.length === 0) {
    throw new Error('There is no music to export');
  }
  if (typeof OfflineAudioContext === 'undefined') {
    throw new Error('This browser does not support offline audio rendering');
  }

  const sampleRate = options.sampleRate || 44100;
  const onProgress = options.onProgress || (() => {});
  const stepDuration = getStepDuration(program.tempo);
  const lead = 0.05;
  const tail = 3.5;
  const totalDuration = lead + program.totalSteps * stepDuration + tail;
  const frameCount = Math.ceil(totalDuration * sampleRate);
  const context = new OfflineAudioContext(2, frameCount, sampleRate);
  const synth = new SynthEngine(context, { tempo: program.tempo });

  onProgress(0.08);

  let cursor = lead;
  program.steps.forEach((step) => {
    const when = cursor + getSwingOffset(step, stepDuration);
    if (step.stepInBar === 0) {
      synth.setDistortion(step.distortion, when);
      synth.applyMix(step.mix, when);
      synth.applySends(step.sends, when);
      synth.setFx(step.fx, when);
    }
    for (const trigger of step.triggers) {
      const notes = trigger.notes && trigger.notes.length ? trigger.notes : trigger.note;
      synth.trigger(
        trigger.instrument,
        notes,
        when,
        stepDuration * (trigger.durationSteps || 1),
        trigger.velocity,
      );
    }
    cursor += stepDuration;
  });

  onProgress(0.22);
  const rendered = await context.startRendering();
  onProgress(0.88);
  const blob = audioBufferToWav(rendered);
  onProgress(1);

  return {
    blob,
    duration: totalDuration,
    sampleRate,
    fileName: options.fileName || 'beatscript.wav',
  };
}

export function downloadWav(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
