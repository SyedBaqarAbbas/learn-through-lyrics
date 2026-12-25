import { afterEach, expect, it, vi } from 'vitest';
import { handleRemote } from './remote';

function press(key: string, time: number, repeat = false) {
  const event = new KeyboardEvent('keydown', { key, repeat, cancelable: true });
  Object.defineProperty(event, 'timeStamp', { value: time });
  handleRemote(event);
  return event.defaultPrevented;
}

function focus(selector: string) {
  document.querySelector<HTMLElement>(selector)!.focus();
}

afterEach(() => {
  document.body.replaceChildren();
  press('Escape', 0);
});

it('guards automatically focused choices and summary actions against a second OK', () => {
  document.body.innerHTML = `
    <div class="choices" data-row><button>First</button><button>Second</button></div>
    <div class="summary"><button>Practice again</button></div>`;
  focus('.choices button');
  expect(press('Enter', 100)).toBe(false);
  focus('.choices button:last-child');
  expect(press('Enter', 160)).toBe(true);
  expect(press('Enter', 800, true)).toBe(true);
  expect(press('Enter', 1100)).toBe(false);
  focus('.summary button');
  expect(press('Enter', 1200)).toBe(true);
  expect(press('Enter', 1700)).toBe(false);
});

it('allows deliberate D-pad navigation, typed answers and playback controls', () => {
  document.body.innerHTML = `
    <div class="choices" data-row><button>First</button><button>Second</button></div>
    <div class="exercise"><form><input placeholder="Answer"></form></div>
    <div class="controls"><button>Play</button></div>`;
  focus('.choices button');
  expect(press('Enter', 100)).toBe(false);
  press('ArrowRight', 130);
  expect(press('Enter', 160)).toBe(false);
  focus('input');
  expect(press('Enter', 200)).toBe(false);
  focus('.controls button');
  expect(press('Enter', 210)).toBe(false);
  expect(press('Enter', 220)).toBe(false);
});

it('skips disabled controls and entirely disabled rows in both directions', () => {
  document.body.innerHTML = `
    <div data-row><button id="a">First</button><button disabled>Wrong</button>
      <button aria-disabled="true">Unavailable</button><button id="b">Last</button></div>
    <div data-row><button disabled>Wrong</button></div>
    <div data-row><button disabled>Previous</button><button id="c">Replay</button></div>`;
  focus('#a');
  for (const [key, target] of [['ArrowRight', 'b'], ['ArrowDown', 'c'], ['ArrowUp', 'a']]) {
    press(key, 100);
    expect(document.activeElement?.id).toBe(target);
  }
  focus('#b');
  press('ArrowLeft', 200);
  expect(document.activeElement?.id).toBe('a');
});

it('allows doubled letters but blocks held OK and a stray OK after checking', () => {
  document.body.innerHTML = `
    <section class="exercise"><div class="letter-bank">
      <div class="letters" data-row><button>o</button></div>
      <div data-row><button type="submit">Check</button></div>
    </div></section>`;
  focus('.letters button');
  expect(press('Enter', 100)).toBe(false);
  expect(press('Enter', 180)).toBe(false);
  expect(press('Enter', 220, true)).toBe(true);
  press('ArrowDown', 300);
  expect(press('Enter', 350)).toBe(false);
  focus('.letters button');
  expect(press('Enter', 420)).toBe(true);
  expect(press('Enter', 800)).toBe(false);
});

it('moves between replay and meaning and scrolls tall cards before leaving them', () => {
  document.body.innerHTML = `
    <header data-row><button>Watch</button><button id="quiz">Quiz</button></header>
    <div class="review">
      <article data-row><button id="a">Replay</button><button id="first">Meaning</button></article>
      <article data-row><button id="b">Replay</button><button id="second">Meaning</button></article>
    </div>
    <div data-row><button id="again" data-resume>Retry</button></div>`;
  const panel = document.querySelector('.review')!;
  Object.defineProperties(panel, { scrollHeight: { value: 300 }, clientHeight: { value: 100 } });
  vi.spyOn(panel, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 200, 100));
  vi.spyOn(panel.firstElementChild!, 'getBoundingClientRect')
    .mockImplementation(() => new DOMRect(0, -panel.scrollTop, 200, 150));
  for (const id of ['first', 'second']) {
    vi.spyOn(document.getElementById(id)!, 'getBoundingClientRect').mockReturnValue(new DOMRect(100, 10, 50, 20));
  }
  vi.spyOn(document.querySelector('#quiz')!, 'getBoundingClientRect').mockReturnValue(new DOMRect(100, 0, 50, 20));
  focus('#a');
  press('ArrowUp', 50);
  expect(document.querySelector('#quiz')).toHaveFocus();
  focus('#a');
  press('ArrowRight', 100);
  expect(document.querySelector('#first')).toHaveFocus();
  press('ArrowDown', 200);
  expect(panel.scrollTop).toBe(50);
  expect(document.querySelector('#first')).toHaveFocus();
  press('ArrowDown', 300);
  expect(document.querySelector('#second')).toHaveFocus();
  press('ArrowLeft', 400);
  expect(document.querySelector('#b')).toHaveFocus();
  press('ArrowDown', 500);
  expect(document.querySelector('#again')).toHaveFocus();
  press('ArrowUp', 600);
  expect(document.querySelector('#b')).toHaveFocus();
});

it('skips unavailable meanings while keeping the same route up to the lesson controls', () => {
  document.body.innerHTML = `
    <header data-row><button>Watch</button><button id="quiz">Quiz</button></header>
    <div class="review">
      <article data-row><button id="replay">Replay</button><span>Meaning unavailable</span></article>
    </div>`;
  for (const selector of ['#quiz', '.review span']) {
    vi.spyOn(document.querySelector(selector)!, 'getBoundingClientRect').mockReturnValue(new DOMRect(100, 0, 50, 20));
  }
  focus('#replay');
  press('ArrowRight', 50);
  expect(document.querySelector('#replay')).toHaveFocus();
  press('ArrowUp', 100);
  expect(document.querySelector('#quiz')).toHaveFocus();
});
