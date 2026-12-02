/**
 * Preservation property tests (path-bar-height-shrinks-on-edit, Property 2).
 * Observed on unfixed code; must keep passing after the fix.
 * **Validates: Requirements 3.1, 3.2, 3.3, 3.4, 3.6**
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import fc from 'fast-check';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AddressBar } from './AddressBar';

afterEach(cleanup);

const segment = fc.stringMatching(/^[A-Za-z0-9_-]{1,12}$/);
/** Folder path below the root: `C:\a\b\c`, or the root `C:\` itself. */
const folderPath = fc.array(segment, { maxLength: 5 }).map((parts) => (parts.length ? `C:\\${parts.join('\\')}` : 'C:\\'));

const display = () => screen.getByLabelText('Current folder');
const input = () => screen.getByRole('textbox', { name: 'Address' }) as HTMLInputElement;

describe('AddressBar preservation', () => {
  it('clicking a segment navigates to the expected prefix path and does not enter edit mode (3.1)', () => {
    fc.assert(
      fc.property(folderPath, fc.nat(), (path, n) => {
        cleanup();
        const onNavigate = vi.fn();
        render(<AddressBar path={path} onNavigate={onNavigate} />);
        const names = path.split('\\').filter(Boolean);
        const i = n % names.length;
        const buttons = screen.getAllByRole('button');
        expect(buttons).toHaveLength(names.length);
        fireEvent.click(buttons[i]!);
        expect(onNavigate).toHaveBeenCalledTimes(1);
        expect(onNavigate).toHaveBeenCalledWith(names.slice(0, i + 1).join('\\') + (i === 0 ? '\\' : ''));
        expect(screen.queryByRole('textbox')).toBeNull();
        expect(display()).toBeTruthy();
      }),
    );
  });

  it('clicking the empty area enters edit mode with the current path selected (3.2)', () => {
    fc.assert(
      fc.property(folderPath, (path) => {
        cleanup();
        const onNavigate = vi.fn();
        render(<AddressBar path={path} onNavigate={onNavigate} />);
        fireEvent.click(display());
        const el = input();
        expect(el.value).toBe(path);
        expect(el.selectionStart).toBe(0);
        expect(el.selectionEnd).toBe(path.length);
        expect(onNavigate).not.toHaveBeenCalled();
      }),
    );
  });

  it('Enter navigates to the trimmed typed path, Esc and blur cancel (3.3, 3.4, 3.6)', () => {
    const action = fc.constantFrom('enter', 'escape', 'blur');
    fc.assert(
      fc.property(folderPath, fc.stringMatching(/^[ A-Za-z0-9:\\_-]{0,20}$/), action, (path, typed, act) => {
        cleanup();
        const onNavigate = vi.fn();
        render(<AddressBar path={path} onNavigate={onNavigate} />);
        fireEvent.click(display());
        fireEvent.change(input(), { target: { value: typed } });
        if (act === 'enter') fireEvent.keyDown(input(), { key: 'Enter' });
        else if (act === 'escape') fireEvent.keyDown(input(), { key: 'Escape' });
        else fireEvent.blur(input());

        // Back to display mode in every case.
        expect(screen.queryByRole('textbox')).toBeNull();
        const target = typed.trim();
        if (act === 'enter' && target && target !== path) {
          expect(onNavigate).toHaveBeenCalledTimes(1);
          expect(onNavigate).toHaveBeenCalledWith(target);
        } else {
          expect(onNavigate).not.toHaveBeenCalled();
        }
        // Display shows the unchanged current path.
        expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(path.split('\\').filter(Boolean));
      }),
    );
  });

  it('forwards an invalid path to onNavigate unchanged so the host decides how to report it (3.5)', () => {
    const onNavigate = vi.fn();
    render(<AddressBar path="C:\\" onNavigate={onNavigate} />);
    fireEvent.click(display());
    fireEvent.change(input(), { target: { value: 'C:\\No\\Such\\Folder' } });
    fireEvent.keyDown(input(), { key: 'Enter' });
    expect(onNavigate).toHaveBeenCalledWith('C:\\No\\Such\\Folder');
  });
});
