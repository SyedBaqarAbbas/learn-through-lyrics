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

it('enters a scrolling review with Right and navigates cards separately from scrolling', () => {
  document.body.innerHTML = `
    <div data-scroll tabindex="-1">
      <article data-row><button id="first">Meaning</button></article>
      <article data-row><button id="second">Meaning</button></article>
    </div>
    <div data-row><button id="again">Practice again</button></div>`;
  focus('#again');
  press('ArrowUp', 100);
  expect(document.querySelector('[data-scroll]')).toHaveFocus();
  vi.spyOn(document.querySelector('#first')!, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 10, 50, 20));
  press('ArrowRight', 200);
  expect(document.querySelector('#first')).toHaveFocus();
  press('ArrowDown', 300);
  expect(document.querySelector('#second')).toHaveFocus();
  press('ArrowLeft', 400);
  expect(document.querySelector('[data-scroll]')).toHaveFocus();
  press('ArrowDown', 500);
  expect(document.querySelector('#again')).toHaveFocus();
});
