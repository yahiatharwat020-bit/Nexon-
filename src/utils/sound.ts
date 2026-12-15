// Pure Web Audio API focus timer alarm & chime synthesis (no external audio files)

export type AlarmSoundId = 'chime' | 'bell' | 'pulse';

export const ALARM_SOUND_OPTIONS: { id: AlarmSoundId; label: string; description: string }[] = [
  { id: 'chime', label: 'Warm Triad Chime', description: 'Gentle rising harmonic chord' },
  { id: 'bell', label: 'Sanctuary Bell', description: 'Clear resonant chime' },
  { id: 'pulse', label: 'Crisp Double Pulse', description: 'Distinct two-beat timer alert' },
];

type WindowWithWebkitAudio = typeof window & {
  webkitAudioContext?: typeof AudioContext;
};

let sharedAudioCtx: AudioContext | null = null;
let alarmIntervalId: number | null = null;
let alarmCycleCount = 0;
let currentAutoStopCallback: (() => void) | null = null;

const MAX_ALARM_CYCLES = 12; // ~28 seconds if unacknowledged
const ALARM_REPEAT_MS = 2400;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx = window.AudioContext || (window as WindowWithWebkitAudio).webkitAudioContext;
  if (!AudioCtx) return null;

  if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
    sharedAudioCtx = new AudioCtx();
  }
  return sharedAudioCtx;
}

/**
 * Must be called inside a direct user interaction (e.g. clicking Start Timer / Test Sound)
 * so Android WebView and mobile/desktop browsers unlock audio playback for later completion.
 */
export function unlockAudioContext(): boolean {
  try {
    const ctx = getAudioContext();
    if (!ctx) return false;

    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }

    // Play a zero-amplitude 1-sample buffer to ensure WebView/Safari unlocks the output pipeline
    const buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    source.start(0);
    return true;
  } catch {
    return false;
  }
}

function scheduleTone(
  ctx: AudioContext,
  freq: number,
  startOffset: number,
  duration: number,
  peakGain: number,
  type: OscillatorType = 'sine'
): void {
  const startTime = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, startTime);

  gain.gain.setValueAtTime(0.0001, startTime);
  gain.gain.exponentialRampToValueAtTime(peakGain, startTime + 0.025);
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(startTime);
  osc.stop(startTime + duration + 0.04);
}

export function playAlarmPattern(soundId: AlarmSoundId = 'chime'): boolean {
  try {
    const ctx = getAudioContext();
    if (!ctx) return false;

    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }

    if (soundId === 'bell') {
      // Resonant sanctuary bell with octave overtone
      scheduleTone(ctx, 659.25, 0, 1.35, 0.28, 'sine');
      scheduleTone(ctx, 1318.51, 0, 0.8, 0.1, 'triangle');
      scheduleTone(ctx, 659.25, 0.65, 1.25, 0.24, 'sine');
      return true;
    }

    if (soundId === 'pulse') {
      // Crisp double pulse alert
      scheduleTone(ctx, 880, 0, 0.22, 0.26, 'triangle');
      scheduleTone(ctx, 880, 0.28, 0.22, 0.26, 'triangle');
      scheduleTone(ctx, 1046.5, 0.58, 0.45, 0.28, 'sine');
      return true;
    }

    // Default: Warm Triad Chime (C5 -> E5 -> G5 -> C6)
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      scheduleTone(ctx, freq, idx * 0.13, 0.95, 0.24, 'sine');
    });
    return true;
  } catch {
    return false;
  }
}

export function stopActiveAlarm(): void {
  if (alarmIntervalId !== null && typeof window !== 'undefined') {
    window.clearInterval(alarmIntervalId);
    alarmIntervalId = null;
  }
  alarmCycleCount = 0;
  currentAutoStopCallback = null;
}

export function startRepeatingAlarm(soundId: AlarmSoundId = 'chime', onAutoStop?: () => void): boolean {
  stopActiveAlarm();
  currentAutoStopCallback = onAutoStop ?? null;
  alarmCycleCount = 1;

  const played = playAlarmPattern(soundId);

  if (typeof window !== 'undefined') {
    alarmIntervalId = window.setInterval(() => {
      if (alarmCycleCount >= MAX_ALARM_CYCLES) {
        const cb = currentAutoStopCallback;
        stopActiveAlarm();
        cb?.();
        return;
      }
      alarmCycleCount += 1;
      playAlarmPattern(soundId);
    }, ALARM_REPEAT_MS);
  }

  return played;
}

export function testAlarmSound(soundId: AlarmSoundId = 'chime'): boolean {
  stopActiveAlarm();
  unlockAudioContext();
  return playAlarmPattern(soundId);
}

export function playGentleChime(soundId: AlarmSoundId = 'chime'): void {
  playAlarmPattern(soundId);
}
