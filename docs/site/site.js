const menu = document.querySelector('.menu');
const links = document.querySelector('#links');
menu.hidden = false;
menu.addEventListener('click', () => {
  menu.setAttribute('aria-expanded', String(menu.getAttribute('aria-expanded') !== 'true'));
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') {
    event.preventDefault();
    menu.setAttribute('aria-expanded', 'false');
    menu.focus();
  }
});
document.addEventListener('click', event => {
  if (!menu.contains(event.target)) menu.setAttribute('aria-expanded', 'false');
});
document.addEventListener('focusin', event => {
  if (event.target !== menu && !links.contains(event.target)) menu.setAttribute('aria-expanded', 'false');
});

// Reveal the relevant instructions when arriving from a help link.
function revealSection() {
  const section = document.getElementById(location.hash.slice(1));
  if (section instanceof HTMLDetailsElement) section.open = true;
}
window.addEventListener('hashchange', revealSection);
revealSection();

const recall = document.querySelector('.recall');
if (recall) {
  const word = recall.querySelector('input');
  let mistakes = 0;
  const feedback = recall.querySelector('.feedback');
  recall.hidden = false;
  recall.addEventListener('submit', event => {
    event.preventDefault();
    if (word.value.trim().toLowerCase() === 'caught') {
      recall.querySelector('label').textContent = 'We caught the last train to the sea.';
      recall.querySelector('.controls').hidden = true;
      feedback.textContent = 'Right. “Caught” is the past tense of “catch”.';
      feedback.tabIndex = -1;
      feedback.focus({ preventScroll: true });
    } else {
      mistakes++;
      feedback.textContent = mistakes === 1 ? 'Try the past tense of “catch”.' : 'The word is “caught”. Type it to finish.';
      word.focus();
      word.select();
    }
  });
}
