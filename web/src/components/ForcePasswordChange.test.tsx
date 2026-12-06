import React from 'react';
import '@testing-library/jest-dom';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ThemeProvider, createTheme } from '@mui/material';
import ForcePasswordChange from './ForcePasswordChange';

const mockAuth = {
  user: { email: 'operator@example.com', mustChangePassword: true },
  changePassword: jest.fn(),
  logout: jest.fn(),
};

jest.mock('../context/AuthContext', () => ({
  useAuth: () => mockAuth,
}));

jest.mock('./brand/AuthChrome', () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

const renderScreen = () => render(
  <ThemeProvider theme={createTheme({ palette: { mode: 'dark' } })}>
    <ForcePasswordChange>
      <div>Workspace content</div>
    </ForcePasswordChange>
  </ThemeProvider>,
);

describe('ForcePasswordChange', () => {
  beforeEach(() => {
    mockAuth.user = { email: 'operator@example.com', mustChangePassword: true };
    mockAuth.changePassword.mockReset();
    mockAuth.logout.mockReset();
  });

  it('renders the workspace once rotation is complete', () => {
    mockAuth.user = { email: 'operator@example.com', mustChangePassword: false };
    renderScreen();
    expect(screen.getByText('Workspace content')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Secure your workspace/i })).toBeNull();
  });

  it('shows the signed-in identity and keeps submit disabled until all rules pass', () => {
    renderScreen();
    expect(screen.getByRole('heading', { name: /Secure your workspace/i })).toBeInTheDocument();
    expect(screen.getByText('operator@example.com')).toBeInTheDocument();

    const update = screen.getByRole('button', { name: /Update password/i });
    expect(update).toBeDisabled();

    fireEvent.change(screen.getByLabelText(/^Current password/i), { target: { value: 'Old-Password-42!' } });
    fireEvent.change(screen.getByLabelText(/^New password/i), { target: { value: 'New-Password-43!' } });
    expect(update).toBeDisabled();

    fireEvent.change(screen.getByLabelText(/Confirm new password/i), { target: { value: 'New-Password-43!' } });
    expect(update).toBeEnabled();
  });

  it('submits the current and new password after validation', async () => {
    mockAuth.changePassword.mockResolvedValue(undefined);
    renderScreen();

    fireEvent.change(screen.getByLabelText(/^Current password/i), { target: { value: 'Old-Password-42!' } });
    fireEvent.change(screen.getByLabelText(/^New password/i), { target: { value: 'New-Password-43!' } });
    fireEvent.change(screen.getByLabelText(/Confirm new password/i), { target: { value: 'New-Password-43!' } });
    fireEvent.click(screen.getByRole('button', { name: /Update password/i }));

    await waitFor(() => {
      expect(mockAuth.changePassword).toHaveBeenCalledWith('Old-Password-42!', 'New-Password-43!');
    });
  });

  it('surfaces the API error without discarding the form', async () => {
    mockAuth.changePassword.mockRejectedValue({
      response: { data: { error: 'password_change_required' } },
    });
    renderScreen();

    fireEvent.change(screen.getByLabelText(/^Current password/i), { target: { value: 'Old-Password-42!' } });
    fireEvent.change(screen.getByLabelText(/^New password/i), { target: { value: 'New-Password-43!' } });
    fireEvent.change(screen.getByLabelText(/Confirm new password/i), { target: { value: 'New-Password-43!' } });
    fireEvent.click(screen.getByRole('button', { name: /Update password/i }));

    expect(await screen.findByText('password_change_required')).toBeInTheDocument();
    expect(screen.getByLabelText(/^New password/i)).toHaveValue('New-Password-43!');
  });
});
