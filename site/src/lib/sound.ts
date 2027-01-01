// A short chime for a correct answer, made by the browser, so there is no sound file.

const key = 'dmt-sound';
let context: AudioContext | undefined;

export function soundOn() {
  try {
    return localStorage.getItem(key) !== 'off';
  } catch {
    return true;
  }
}

export function setSoundOn(on: boolean) {
  try {
    localStorage.setItem(key, on ? 'on' : 'off');
  } catch {
    // Storage is switched off, so the choice lasts only until the page changes.
  }
}

/** Call straight from a click: some phones only allow sound that starts there. */
export function readySound() {
  if (!soundOn()) return;
  try {
    context ??= new AudioContext();
    void context.resume();
  } catch {
    // No sound on this device. The written "Correct" still shows.
  }
}

/** Plays notes one after another, each [pitch, seconds from now, length]. */
function play(notes: [number, number, number][]) {
  readySound();
  if (!context || !soundOn()) return;
  const now = context.currentTime;
  for (const [pitch, delay, length] of notes) {
    const start = now + delay;
    const note = context.createOscillator();
    const volume = context.createGain();
    note.frequency.value = pitch;
    volume.gain.setValueAtTime(0.0001, start);
    volume.gain.exponentialRampToValueAtTime(0.18, start + 0.02);
    volume.gain.exponentialRampToValueAtTime(0.0001, start + length);
    note.connect(volume).connect(context.destination);
    note.start(start);
    note.stop(start + length);
  }
}

// Four sounds, each for one thing only, so a student can tell them apart.
// Every note is [pitch, seconds from now, length].

/** A correct answer: two quick rising notes. */
export const playCorrect = () => play([[659.25, 0, 0.3], [987.77, 0.1, 0.3]]);

/** A wrong answer: two lower notes that fall. */
export const playWrong = () => play([[392, 0, 0.25], [261.63, 0.14, 0.35]]);

/** The end of any quiz: two taps and a higher note. `after` lets the last answer's sound finish. */
export const playQuizEnd = (after = 0) => play([[587.33, after, 0.14], [587.33, after + 0.17, 0.14], [880, after + 0.34, 0.5]]);

/** A finished worksheet: a climbing tune that ends on a chord. */
export const playWorksheetEnd = (after = 0.45) => play([
  [523.25, after, 0.22], [659.25, after + 0.14, 0.22], [783.99, after + 0.28, 0.22], [1046.5, after + 0.42, 0.22],
  [783.99, after + 0.64, 0.8], [1046.5, after + 0.64, 0.8], [1318.51, after + 0.64, 0.8],
]);
