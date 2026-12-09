import { render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import '@testing-library/jest-dom/vitest';
import AppErrorBoundary from './AppErrorBoundary.jsx';

it('offers a manual reload if a page cannot render', () => {
  const unavailable = new Error('Route chunk unavailable');
  function UnavailablePage() {
    throw unavailable;
  }
  const handleExpectedError = event => { if (event.error === unavailable) event.preventDefault(); };
  window.addEventListener('error', handleExpectedError);
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  try {
    render(<AppErrorBoundary><UnavailablePage /></AppErrorBoundary>);
    expect(screen.getByRole('heading', { name: 'Không thể mở trang' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Tải lại trang' })).toBeVisible();
  } finally {
    log.mockRestore();
    window.removeEventListener('error', handleExpectedError);
  }
});
