const audio = document.querySelector('audio');
const play = document.querySelector('.play');
const wave = document.querySelector('.wave');
const error = document.querySelector('.error');

// The opening sentence of the bundled spoken lesson, sampled every 50 ms.
const levels = [
  11, 8, 8, 8, 8, 8, 8, 8, 33, 100, 96, 69, 11, 21, 64, 68, 62, 28, 11,
  11, 8, 8, 37, 53, 67, 73, 69, 62, 52, 54, 33, 12, 27, 63, 78, 69, 69, 69,
  64, 55, 42, 12, 8, 8, 8, 8, 8, 8, 8, 8, 8, 26, 48, 84, 91, 85, 75, 67,
  62, 64, 56, 19, 45, 65, 84, 76, 62, 68, 57, 45, 33, 18, 8, 8, 8, 8,
];
const end = levels.length * 0.05;
for (const level of levels) {
  const bar = document.createElement('span');
  bar.style.height = level + '%';
  wave.append(bar);
}

async function playLine() {
  if (audio.currentTime >= end - 0.05) audio.currentTime = 0;
  error.hidden = true;
  try {
    await audio.play();
  } catch (reason) {
    if (reason.name !== 'AbortError') error.hidden = false;
  }
}

play.onclick = () => audio.paused ? playLine() : audio.pause();
audio.onplay = () => {
  play.classList.add('playing');
  play.setAttribute('aria-label', 'Pause the line');
};
audio.onpause = () => {
  play.classList.remove('playing');
  play.setAttribute('aria-label', audio.currentTime >= end - 0.05 ? 'Replay the line' : 'Play the line');
};
audio.ontimeupdate = () => {
  // Also stop on browsers that ignore the media fragment.
  if (audio.currentTime >= end) audio.pause();
  Array.from(wave.children).forEach((bar, index) => {
    bar.classList.toggle('played', index * 0.05 < audio.currentTime);
  });
};
window.addEventListener('pagehide', () => audio.pause());

const exercise = document.querySelector('.exercise');
if (exercise) {
  const pitch = document.querySelector('.pitch');
  const start = document.querySelector('#try');
  const close = document.querySelector('#close');
  const choices = document.querySelector('.choices');
  const feedback = document.querySelector('.feedback');
  const blank = document.querySelector('#blank');
  const next = document.querySelector('#continue');

  start.hidden = false;
  document.querySelector('#explore').hidden = true;
  play.setAttribute('aria-describedby', 'question');
  start.onclick = () => {
    pitch.hidden = next.hidden = true;
    exercise.hidden = choices.hidden = false;
    blank.textContent = '_____';
    blank.setAttribute('aria-label', 'blank');
    blank.setAttribute('role', 'img');
    feedback.textContent = 'Which word did you hear?';
    for (const button of choices.children) button.disabled = false;
    play.focus({ preventScroll: true });
    playLine();
  };
  close.onclick = () => {
    audio.pause();
    audio.currentTime = 0;
    exercise.hidden = true;
    pitch.hidden = false;
    start.focus({ preventScroll: true });
  };
  document.addEventListener('keydown', event => {
    if (!event.defaultPrevented && event.key === 'Escape' && !exercise.hidden) close.click();
  });
  for (const button of choices.children) {
    button.onclick = () => {
      if (button.textContent !== 'caught') {
        button.disabled = true;
        feedback.textContent = 'Try again. They got on the train just in time.';
        choices.querySelector('button:enabled').focus({ preventScroll: true });
        return;
      }
      blank.textContent = 'caught';
      blank.removeAttribute('aria-label');
      blank.removeAttribute('role');
      choices.hidden = true;
      feedback.textContent = 'Right. “Caught” means they got on in time.';
      next.hidden = false;
      next.focus({ preventScroll: true });
    };
  }
}

const slow = document.querySelector('.slow');
if (slow) {
  const speed = slow.querySelector('.speed');
  const toggle = slow.querySelector('#toggle');
  const caption = slow.querySelector('#caption');
  // Approximate word onsets in this recording. Follow the media clock at either speed.
  const starts = [0.38, 0.65, 1.1, 1.35, 1.7, 2.55, 2.8, 3.04];
  const words = caption.textContent.split(' ');
  caption.replaceChildren();
  for (const word of words) {
    const span = document.createElement('span');
    span.textContent = word;
    caption.append(span, ' ');
  }
  let frame;
  function highlight() {
    const active = starts.findLastIndex(time => audio.currentTime >= time);
    Array.from(caption.children).forEach((word, index) => {
      word.classList.toggle('current', index === active && audio.currentTime < 3.58);
    });
    if (!audio.paused) frame = requestAnimationFrame(highlight);
  }
  audio.addEventListener('play', highlight);
  audio.addEventListener('pause', () => {
    cancelAnimationFrame(frame);
    highlight();
  });
  slow.hidden = false;
  speed.onclick = () => {
    const slower = audio.playbackRate === 1;
    audio.playbackRate = slower ? 0.75 : 1;
    speed.setAttribute('aria-pressed', String(slower));
    if (audio.paused) playLine();
  };
  toggle.onclick = () => {
    caption.classList.toggle('concealed');
    const shown = !caption.classList.contains('concealed');
    toggle.textContent = shown ? 'Hide words' : 'Show words';
    toggle.setAttribute('aria-expanded', String(shown));
  };
}
