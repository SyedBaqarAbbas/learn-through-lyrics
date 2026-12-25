const sample = document.querySelector('.sample');
const audio = sample.querySelector('audio');
const play = sample.querySelector('.play');
const wave = sample.querySelector('.wave');
const choices = sample.querySelector('.choices');
const feedback = sample.querySelector('.feedback');
const blank = sample.querySelector('#blank');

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
play.hidden = choices.hidden = feedback.hidden = false;

play.onclick = async () => {
  if (!audio.paused) {
    audio.pause();
    return;
  }
  if (audio.currentTime >= end - 0.05) audio.currentTime = 0;
  try {
    await audio.play();
  } catch {
    feedback.textContent = 'Audio unavailable. Try the sentence from context.';
  }
};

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

for (const button of choices.children) {
  button.onclick = () => {
    if (button.textContent !== 'caught') {
      button.classList.add('miss');
      button.disabled = true;
      feedback.textContent = 'Try again. They got on the train just in time.';
      return;
    }
    button.classList.add('hit');
    blank.textContent = 'caught';
    blank.removeAttribute('aria-label');
    blank.removeAttribute('role');
    feedback.textContent = 'Correct! To catch a train means to get on it in time.';
    for (const option of choices.children) {
      option.disabled = true;
    }
  };
}
