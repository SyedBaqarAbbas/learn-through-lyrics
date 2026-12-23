import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { CopyrightNoticeModal } from './CopyrightNoticeModal';

test('the notice handles both Tab directions and restores focus after dismissal', () => {
  const backgroundAction = vi.fn();
  function Lesson() {
    const [open, setOpen] = useState(false);
    return (
      <>
        <button onClick={() => setOpen(true)}>Legal Notice</button>
        <button onClick={backgroundAction}>Import Subtitles</button>
        <button onClick={backgroundAction}>Restore Backup</button>
        <CopyrightNoticeModal isOpen={open} onClose={() => setOpen(false)} />
      </>
    );
  }

  render(<Lesson />);
  const opener = screen.getByText('Legal Notice');
  opener.focus();
  fireEvent.click(opener);
  const dismiss = screen.getByText('I Understand');
  expect(dismiss).toHaveFocus();
  for (const shiftKey of [false, true]) {
    expect(fireEvent.keyDown(dismiss, { key: 'Tab', shiftKey })).toBe(false);
    expect(dismiss).toHaveFocus();
  }
  fireEvent.click(dismiss);
  expect(dismiss).not.toBeInTheDocument();
  expect(opener).toHaveFocus();

  fireEvent.click(opener);
  fireEvent.keyDown(screen.getByText('I Understand'), { key: 'Escape' });
  expect(screen.queryByText('I Understand')).not.toBeInTheDocument();
  expect(opener).toHaveFocus();
  expect(backgroundAction).not.toHaveBeenCalled();
});
