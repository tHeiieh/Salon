const frequency = document.querySelector('#frequency');
const frequencyValue = document.querySelector('#frequency-value');
const level = document.querySelector('#level');
const levelValue = document.querySelector('#level-value');
const play = document.querySelector('#play');
const stop = document.querySelector('#stop');
const status = document.querySelector('#status');

const AudioContextClass = window.AudioContext ?? window.webkitAudioContext;
const maxDemoFrequency = Number(frequency.max);
const duration = 20;
const fade = 0.05;
const maxGain = 0.02;
let audioContext;
let playback;

function updateFrequency() {
  const hertz = Number(frequency.value);
  frequencyValue.value = `${(hertz / 1000).toFixed(1)} kHz`;
  frequency.setAttribute('aria-valuetext', frequencyValue.value);

  if (playback?.oscillator) {
    playback.oscillator.frequency.setTargetAtTime(hertz, audioContext.currentTime, 0.01);
  }
}

function updateLevel() {
  levelValue.value = `${level.value}%`;
  level.setAttribute('aria-valuetext', levelValue.value);

  if (playback?.volume && !stop.disabled) {
    playback.volume.gain.setTargetAtTime(maxGain * Number(level.value) / 100, audioContext.currentTime, 0.01);
  }
}

function finish(session, message) {
  session.oscillator?.disconnect();
  session.volume?.disconnect();
  session.envelope?.disconnect();

  if (playback === session) {
    playback = undefined;
    play.disabled = false;
    stop.disabled = true;
    status.textContent = message;
  }
}

async function playTone() {
  if (playback) return;

  const session = { endMessage: 'Tone finished.' };
  playback = session;
  play.disabled = true;
  stop.disabled = false;
  status.textContent = 'Starting audio…';

  try {
    audioContext ??= new AudioContextClass();
    await audioContext.resume();
    if (playback !== session) return;

    const step = Number(frequency.step);
    const nyquistLimit = Math.floor((audioContext.sampleRate / 2 - 1) / step) * step;
    if (nyquistLimit < Number(frequency.min)) {
      finish(session, 'This audio output cannot play the demo frequency range.');
      return;
    }

    frequency.max = Math.min(maxDemoFrequency, nyquistLimit);
    frequency.value = Math.min(Number(frequency.value), Number(frequency.max));
    updateFrequency();

    const oscillator = audioContext.createOscillator();
    const volume = audioContext.createGain();
    const envelope = audioContext.createGain();
    const now = audioContext.currentTime;
    const end = now + duration;
    Object.assign(session, { oscillator, volume, envelope, end });

    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(Number(frequency.value), now);
    volume.gain.setValueAtTime(maxGain * Number(level.value) / 100, now);
    envelope.gain.setValueAtTime(0, now);
    envelope.gain.linearRampToValueAtTime(1, now + fade);
    envelope.gain.setValueAtTime(1, end - fade);
    envelope.gain.linearRampToValueAtTime(0, end);

    oscillator.connect(volume).connect(envelope).connect(audioContext.destination);
    oscillator.onended = () => finish(session, session.endMessage);
    oscillator.start(now);
    oscillator.stop(end);
    status.textContent = 'Playing. Some speakers may produce little or no sound.';
  } catch {
    finish(session, 'Could not start audio in this browser.');
  }
}

function stopTone() {
  if (!playback || stop.disabled) return;

  if (!playback.oscillator) {
    finish(playback, 'Tone stopped.');
    return;
  }

  stop.disabled = true;
  playback.endMessage = 'Tone stopped.';
  const now = audioContext.currentTime;
  playback.volume.gain.setTargetAtTime(0, now, 0.008);
  playback.oscillator.stop(Math.min(now + fade, playback.end));
}

frequency.addEventListener('input', updateFrequency);
level.addEventListener('input', updateLevel);
stop.addEventListener('click', stopTone);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) stopTone();
});
window.addEventListener('pagehide', stopTone);

if (AudioContextClass) {
  play.addEventListener('click', playTone);
} else {
  play.disabled = true;
  status.textContent = 'This browser does not support Web Audio.';
}

updateFrequency();
updateLevel();
