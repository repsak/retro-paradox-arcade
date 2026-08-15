// BROWSER-ONLY: Web Audio API, не исполняется в Web Worker.
//
// Все звуки синтезируются в рантайме — ни одного аудиофайла.
// Таблица событий — docs/02_art_style_8bit.md §7.

const MASTER_VOLUME = 0.25;
const MAX_VOICES = 4;

export function createAudio() {
  let ctx = null;
  let masterGain = null;
  let muted = true;
  const activeVoices = []; // стек стоп-функций, приоритет у последнего события

  function unlock() {
    if (ctx) return;
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    ctx = new AudioContextClass();
    masterGain = ctx.createGain();
    masterGain.gain.value = MASTER_VOLUME;
    masterGain.connect(ctx.destination);
  }

  function setMuted(value) {
    muted = value;
  }

  function addVoice(stopFn) {
    if (activeVoices.length >= MAX_VOICES) {
      const oldest = activeVoices.shift();
      try { oldest(); } catch { /* голос уже завершился сам */ }
    }
    activeVoices.push(stopFn);
    return stopFn;
  }

  function removeVoice(entry) {
    const idx = activeVoices.indexOf(entry);
    if (idx !== -1) activeVoices.splice(idx, 1);
  }

  function tone(freq, durationMs, type = 'square', gainPeak = 0.5, startOffsetSec = 0) {
    const now = ctx.currentTime + startOffsetSec;
    const dur = durationMs / 1000;

    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(now);
    osc.stop(now + dur + 0.02);

    const stopFn = () => { try { osc.stop(); } catch { /* уже остановлен */ } };
    const voice = addVoice(stopFn);
    osc.onended = () => {
      removeVoice(voice);
      osc.disconnect();
      gain.disconnect();
    };
  }

  function sweep(freqFrom, freqTo, durationMs, type = 'triangle', gainPeak = 0.4) {
    const now = ctx.currentTime;
    const dur = durationMs / 1000;

    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freqFrom, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(freqTo, 1), now + dur);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(gainPeak, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(now);
    osc.stop(now + dur + 0.02);

    const stopFn = () => { try { osc.stop(); } catch { /* уже остановлен */ } };
    const voice = addVoice(stopFn);
    osc.onended = () => {
      removeVoice(voice);
      osc.disconnect();
      gain.disconnect();
    };
  }

  function arpeggio(freqs, stepMs, type = 'square', gainPeak = 0.4) {
    freqs.forEach((freq, i) => tone(freq, stepMs, type, gainPeak, (i * stepMs) / 1000));
  }

  function noiseBurst(durationMs, filterFrom = 4000, filterTo = 200, gainPeak = 0.3) {
    const now = ctx.currentTime;
    const dur = durationMs / 1000;

    const bufferSize = Math.max(1, Math.ceil(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;

    const source = ctx.createBufferSource();
    source.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(filterFrom, now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(filterTo, 1), now + dur);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(gainPeak, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(masterGain);
    source.start(now);
    source.stop(now + dur);

    const stopFn = () => { try { source.stop(); } catch { /* уже остановлен */ } };
    const voice = addVoice(stopFn);
    source.onended = () => {
      removeVoice(voice);
      source.disconnect();
      filter.disconnect();
      gain.disconnect();
    };
  }

  const SOUNDS = {
    'blip': () => tone(440, 40, 'square', 0.5),
    'blip-hi': () => tone(660, 30, 'square', 0.5),
    'found': () => arpeggio([523, 659, 784], 50, 'square', 0.4),
    'fail': () => sweep(400, 100, 250, 'triangle', 0.4),
    'victory': () => arpeggio([523, 659, 784, 1046, 1046, 1318, 1568, 2093], 50, 'square', 0.4),
    'defeat': () => noiseBurst(600, 4000, 150, 0.35),
    'select': () => tone(880, 20, 'square', 0.4),
    'move': () => tone(660, 15, 'square', 0.35),
    'coop': () => tone(660, 60, 'triangle', 0.4),
    'defect': () => { tone(220, 60, 'square', 0.4); noiseBurst(60, 2000, 500, 0.1); },
    'tick': () => tone(1200, 8, 'square', 0.15),
  };

  function play(soundId) {
    if (muted || !ctx) return;
    const fn = SOUNDS[soundId];
    if (!fn) return;
    if (ctx.state === 'suspended') ctx.resume();
    fn();
  }

  return {
    unlock,
    setMuted,
    play,
    get muted() {
      return muted;
    },
  };
}

export const SOUND_IDS = [
  'blip', 'blip-hi', 'found', 'fail', 'victory',
  'defeat', 'select', 'move', 'coop', 'defect', 'tick',
];
