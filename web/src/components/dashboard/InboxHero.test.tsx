import React from 'react';
import '@testing-library/jest-dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { createTheme, ThemeProvider } from '@mui/material';
import InboxHero from './InboxHero';

const renderHero = (items: Array<{ id: string; title: string; severity: string; resource?: string }>, onSelectItem?: (id: string) => void) =>
  render(
    <ThemeProvider theme={createTheme({ palette: { mode: 'dark' } })}>
      <InboxHero
        eyebrow="Security Cloud"
        title="Inbox"
        subtitle="Investigation queue"
        openCount={1}
        criticalCount={0}
        posture={80}
        items={items}
        onSelectItem={onSelectItem}
      />
    </ThemeProvider>
  );

describe('InboxHero', () => {
  it('exposes queue findings as labelled, keyboard-operable buttons', () => {
    const onSelectItem = jest.fn();
    renderHero([{ id: 'F-1', title: 'Weak TLS configuration', severity: 'HIGH', resource: 'api.example.com' }], onSelectItem);

    const row = screen.getByRole('button', { name: /open finding F-1/i });
    fireEvent.click(row);
    expect(onSelectItem).toHaveBeenCalledWith('F-1');
  });

  it('renders an explicit empty state instead of a fake finding', () => {
    renderHero([]);

    expect(screen.getByText(/no open findings in this workspace/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /open finding/i })).not.toBeInTheDocument();
  });
});
