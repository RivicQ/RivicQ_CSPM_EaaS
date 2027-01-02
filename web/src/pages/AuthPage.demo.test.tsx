import React from 'react';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import AuthPage from './AuthPage';

let mockIsDemo = true;

jest.mock('../context/AuthContext', () => ({
  useAuth: () => ({ isAuthenticated: true, isDemo: mockIsDemo, edition: 'community', backendReachable: false, supabaseEnabled: false }),
}));
jest.mock('../context/DemoTrailContext', () => ({ useDemoTrail: () => ({ start: jest.fn() }) }));

function open() {
  render(
    <MemoryRouter initialEntries={['/login']}>
      <Routes>
        <Route path="/login" element={<AuthPage defaultMode="login" />} />
        <Route path="/dashboard" element={<p>dashboard</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

test('show the sign-in form to a visitor who is in the sample demo', () => {
  mockIsDemo = true;
  open();
  expect(screen.queryByText('dashboard')).toBeNull();
  expect(screen.getByLabelText(/^password/i, { selector: 'input' })).toBeTruthy();
});

test('send a signed-in account on to the console', () => {
  mockIsDemo = false;
  open();
  expect(screen.getByText('dashboard')).toBeTruthy();
});
