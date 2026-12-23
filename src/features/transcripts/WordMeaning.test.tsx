import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { WordMeaning } from './WordMeaning';

it.each(['我们喜欢音乐', 'a full phrase', 'hello', 'hello/mundo'])(
  'does not offer an external link for a known word or multi-word text: %s', word => {
    render(<WordMeaning word={word} className="" />);
    fireEvent.click(screen.getByRole('button', { name: /meaning of/i }));
    expect(screen.queryByRole('link')).toBeNull();
  }
);
