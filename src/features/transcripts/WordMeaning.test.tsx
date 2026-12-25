import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { WordMeaning } from './WordMeaning';
import * as glossary from './glossary';

it.each(['我们喜欢音乐', 'a full phrase', 'hello', 'hello/mundo'])(
  'does not offer an external link for a known word or multi-word text: %s', word => {
    render(<WordMeaning word={word} className="" />);
    fireEvent.click(screen.getByRole('button', { name: /meaning of/i }));
    expect(screen.queryByRole('link')).toBeNull();
  }
);

it.each([
  ['«FRE\u0300RE»', 'French · brother'],
  ['Dormez-vous?', 'French · are you sleeping?'],
  ['DORMEZ‑VOUS', 'French · are you sleeping?'],
  ['Sonnez', 'French · ring, sound'],
  ['les', 'French · the (plural), them'],
  ['mâtines', 'French · matins (morning prayers)'],
  ['¡Hola!', 'Spanish · hello'],
  ['Aprendo', 'Spanish · I learn'],
  ['Pedimos', 'Spanish · we ask for, we order'],
  ['con', 'Spanish · with'],
  ['amiga', 'Spanish · female friend'],
  ['¿Cómo?', 'Spanish · how'],
  ['como', 'Spanish · as, like, I eat'],
])('shows the offline meaning of %s', (word, meaning) => {
  render(<WordMeaning word={word} className="" />);
  fireEvent.click(screen.getByRole('button'));
  expect(screen.getByText(meaning)).toBeVisible();
  expect(screen.queryByRole('link')).toBeNull();
});

it.each([
  ['Osez-vous?', 'osez-vous'],
  ['¡Brújula!', 'br%C3%BAjula'],
])('offers only the selected missing word %s', (word, path) => {
  render(<WordMeaning word={word} className="" />);
  expect(screen.queryByRole('link')).toBeNull();
  fireEvent.click(screen.getByRole('button'));
  expect(screen.getByText(/meaning unavailable/i)).toBeVisible();
  expect(screen.getByRole('link')).toHaveAttribute('href', 'https://en.wiktionary.org/wiki/' + path);
});

it('distinguishes a lookup failure from a missing entry and allows retry', () => {
  const lookup = vi.spyOn(glossary, 'lookupMeaning').mockImplementationOnce(() => {
    throw new Error('Offline lookup error');
  });
  try {
    render(<WordMeaning word="Hola" className="" />);
    const trigger = screen.getByRole('button');
    fireEvent.click(trigger);
    expect(screen.getByText(/lookup failed/i)).toBeVisible();
    expect(screen.queryByText(/meaning unavailable/i)).toBeNull();
    expect(screen.queryByRole('link')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /close meaning/i }));
    fireEvent.click(trigger);
    expect(screen.getByText('Spanish · hello')).toBeVisible();
  } finally {
    lookup.mockRestore();
  }
});
