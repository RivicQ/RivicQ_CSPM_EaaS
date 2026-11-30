import React from 'react';
import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import { ThemeProvider } from '@mui/material';
import { MemoryRouter } from 'react-router-dom';
import Pricing from './Pricing';
import { useAuth } from '../context/AuthContext';
import { platformService } from '../services/api';
import { getAppTheme } from '../theme/theme';
import { STRIPE_PAYMENT_LINK_URL } from '../data/publicInfrastructure';

jest.mock('../context/AuthContext', () => ({
  useAuth: jest.fn(),
}));

jest.mock('../services/api', () => ({
  platformService: {
    plans: jest.fn(),
  },
}));

jest.mock('../components/brand/PublicShell', () => ({ children }: { children?: React.ReactNode }) => <>{children}</>);

jest.mock('../components/brand/ArchifyWorkflowEmbed', () => () => <div data-testid="workflow-embed" />);

const mockUseAuth = useAuth as jest.Mock;

const renderPage = () =>
  render(
    <ThemeProvider theme={getAppTheme('light')}>
      <MemoryRouter>
        <Pricing />
      </MemoryRouter>
    </ThemeProvider>,
  );

describe('Pricing', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUseAuth.mockReturnValue({ backendReachable: true });
    (platformService.plans as jest.Mock).mockResolvedValue({ data: {} });
  });

  it('points purchase to hosted checkout without claiming a completed payment', () => {
    renderPage();

    expect(screen.getByRole('link', { name: 'Buy now' })).toHaveAttribute('href', STRIPE_PAYMENT_LINK_URL);
    expect(screen.getByText(/does not take payment or mark a purchase complete/i)).toBeInTheDocument();
    expect(screen.queryByText(/payment successful|your purchase is complete/i)).not.toBeInTheDocument();
  });

  it('shows an explicit empty state when the catalog returns no plans', async () => {
    (platformService.plans as jest.Mock).mockResolvedValue({ data: { plans: [] } });

    renderPage();

    expect(await screen.findByText(/No plans were returned by the catalog/i)).toBeInTheDocument();
    expect(screen.queryByText('Startup')).not.toBeInTheDocument();
  });
});
