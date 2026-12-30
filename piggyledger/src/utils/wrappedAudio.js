let audioContext;

function getAudioContext() {
  const AudioContextType = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextType) return null;
  audioContext ||= new AudioContextType();
  if (audioContext.state === "suspended") audioContext.resume().catch(() => {});
  return audioContext;
}

function playTone(context, frequency, start, duration, volume = 0.1, type = "sine") {
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, start);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.025);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  oscillator.connect(gain);
  gain.connect(context.destination);
  oscillator.start(start);
  oscillator.stop(start + duration + 0.02);
}

function playNoise(context, start, duration, volume, filterFrequency = 1800) {
  const length = Math.max(1, Math.floor(context.sampleRate * duration));
  const buffer = context.createBuffer(1, length, context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let index = 0; index < length; index += 1) data[index] = Math.random() * 2 - 1;

  const source = context.createBufferSource();
  const filter = context.createBiquadFilter();
  const gain = context.createGain();
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(filterFrequency, start);
  gain.gain.setValueAtTime(volume, start);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  source.buffer = buffer;
  source.connect(filter);
  filter.connect(gain);
  gain.connect(context.destination);
  source.start(start);
  source.stop(start + duration + 0.02);
}

export function playWrappedSound(kind, enabled) {
  if (!enabled || typeof window === "undefined") return;
  try {
    const context = getAudioContext();
    if (!context) return;
    const start = context.currentTime + 0.025;

    if (kind === "whoosh") {
      playTone(context, 540, start, 0.16, 0.035, "triangle");
      playNoise(context, start, 0.13, 0.018, 900);
      return;
    }

    if (kind === "drumroll") {
      const drumLength = 0.075;
      for (let beat = 0; beat < 22; beat += 1) {
        const beatStart = start + beat * 0.085;
        const volume = 0.025 + beat * 0.0012;
        playNoise(context, beatStart, drumLength, volume, 2200);
        playTone(context, 105 - Math.min(30, beat), beatStart, 0.07, 0.018, "triangle");
      }
      const revealAt = start + 1.94;
      playNoise(context, revealAt, 0.42, 0.07, 6800);
      [523.25, 659.25, 783.99].forEach((frequency, index) => {
        playTone(context, frequency, revealAt + index * 0.07, 0.42, 0.075, "sine");
      });
      return;
    }

    if (kind === "celebration") {
      [523.25, 659.25, 783.99].forEach((frequency, index) => {
        playTone(context, frequency, start + index * 0.11, 0.48, 0.1, "sine");
      });
    }
  } catch {
    // Audio is decorative; browser autoplay and device restrictions should not interrupt the story.
  }
}
