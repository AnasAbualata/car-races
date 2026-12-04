export function createRaceAudio(makeContext = () => new AudioContext()) {
  let context;
  let low;
  let high;
  let engine;
  let filter;

  function resume() {
    if (!context) {
      context = makeContext();
      low = context.createOscillator();
      high = context.createOscillator();
      const harmonic = context.createGain();
      engine = context.createGain();
      filter = context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 135;
      filter.Q.value = .35;
      low.type = 'triangle';
      high.type = 'sine';
      low.frequency.value = 36;
      high.frequency.value = 72;
      harmonic.gain.value = .23;
      engine.gain.value = 0;
      low.connect(filter);
      high.connect(harmonic).connect(filter);
      filter.connect(engine).connect(context.destination);
      low.start();
      high.start();
    }
    return context.resume();
  }

  function update({speed, throttle, enabled}) {
    if (!context) return;
    const now = context.currentTime;
    const pitch = 36 + Math.min(Math.abs(speed), 45) * 1.65;
    low.frequency.setTargetAtTime(pitch, now, .13);
    high.frequency.setTargetAtTime(pitch * 2, now, .13);
    filter.frequency.setTargetAtTime(throttle ? 225 : 135, now, .20);
    const volume = enabled ? (throttle ? .022 : .010) : 0;
    engine.gain.setTargetAtTime(volume, now, .13);
  }

  function cue(frequency, muted) {
    if (!context || muted) return;
    const wave = context.createOscillator();
    const envelope = context.createGain();
    const now = context.currentTime;
    wave.frequency.value = frequency;
    envelope.gain.setValueAtTime(0, now);
    envelope.gain.linearRampToValueAtTime(.025, now + .012);
    envelope.gain.exponentialRampToValueAtTime(.001, now + .16);
    wave.connect(envelope).connect(context.destination);
    wave.start(now);
    wave.stop(now + .18);
  }

  return {resume, update, cue};
}
