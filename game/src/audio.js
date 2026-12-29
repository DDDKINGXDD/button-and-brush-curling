// Synthesised rink sounds: granite rumble, the clack of a take-out, brush
// swish and a small scoring chime. No audio files, everything is WebAudio.

export function createSoundKit() {
  let context = null;
  let master = null;
  let rumbleGain = null;
  let swishGain = null;
  let muted = false;

  function noiseBuffer() {
    const length = context.sampleRate * 2;
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.04 * white) / 1.04;
      data[i] = last * 3.2;
    }
    return buffer;
  }

  function startLoop(filterType, frequency, q) {
    const source = context.createBufferSource();
    source.buffer = noiseBuffer();
    source.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.value = frequency;
    filter.Q.value = q;
    const gain = context.createGain();
    gain.gain.value = 0;
    source.connect(filter).connect(gain).connect(master);
    source.start();
    return gain;
  }

  function ensureStarted() {
    if (context) {
      if (context.state === 'suspended') context.resume();
      return true;
    }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return false;
    context = new AudioCtor();
    master = context.createGain();
    master.gain.value = muted ? 0 : 0.9;
    master.connect(context.destination);
    rumbleGain = startLoop('lowpass', 220, 0.6);
    swishGain = startLoop('bandpass', 2600, 0.8);
    return true;
  }

  function setRumble(level) {
    if (!context || !rumbleGain) return;
    rumbleGain.gain.setTargetAtTime(Math.min(0.5, level), context.currentTime, 0.08);
  }

  function setSwish(level) {
    if (!context || !swishGain) return;
    swishGain.gain.setTargetAtTime(Math.min(0.32, level), context.currentTime, 0.05);
  }

  function clack(strength) {
    if (!ensureStarted()) return;
    const now = context.currentTime;
    const osc = context.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1900, now);
    osc.frequency.exponentialRampToValueAtTime(620, now + 0.07);
    const gain = context.createGain();
    const peak = Math.min(0.55, 0.12 + strength * 0.004);
    gain.gain.setValueAtTime(peak, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(gain).connect(master);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  function release() {
    if (!ensureStarted()) return;
    const now = context.currentTime;
    const osc = context.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(180, now + 0.18);
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(gain).connect(master);
    osc.start(now);
    osc.stop(now + 0.22);
  }

  function chime(points) {
    if (!ensureStarted()) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    const count = Math.max(1, Math.min(notes.length, points + 1));
    for (let i = 0; i < count; i++) {
      const at = context.currentTime + i * 0.13;
      const osc = context.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = notes[i];
      const gain = context.createGain();
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(0.22, at + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.55);
      osc.connect(gain).connect(master);
      osc.start(at);
      osc.stop(at + 0.6);
    }
  }

  function toggleMute() {
    muted = !muted;
    if (master) master.gain.value = muted ? 0 : 0.9;
    return muted;
  }

  return {
    ensureStarted,
    setRumble,
    setSwish,
    clack,
    release,
    chime,
    toggleMute,
    get muted() { return muted; },
  };
}
