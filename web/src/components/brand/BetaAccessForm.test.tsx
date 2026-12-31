import React from 'react';
import '@testing-library/jest-dom';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import BetaAccessForm, { BETA_SUBMIT_PATH } from './BetaAccessForm';

const fillValidForm = () => {
  fireEvent.change(screen.getByLabelText(/Full name/i), { target: { value: 'Alex Rivera' } });
  fireEvent.change(screen.getByLabelText(/Work email/i), { target: { value: 'Alex@Example.com' } });
  fireEvent.change(screen.getByLabelText(/Organisation/i), { target: { value: 'Acme Security' } });
  fireEvent.change(screen.getByLabelText(/Use case/i), {
    target: { value: 'Inventory TLS and post-quantum exposure across our cloud accounts.' },
  });
  fireEvent.click(screen.getByLabelText(/Consent to be contacted about beta access/i));
};

describe('BetaAccessForm', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('validates required fields before preparing a fallback email', () => {
    const fetchSpy = jest.spyOn(global, 'fetch' as never).mockImplementation((() => Promise.reject(new Error('no'))) as never);
    render(<BetaAccessForm endpointBase="" />);

    fireEvent.click(screen.getByRole('button', { name: /Prepare beta request email/i }));

    expect(screen.getByText(/Enter your name \(2–120 characters\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Enter a valid work email address/i)).toBeInTheDocument();
    expect(screen.getByText(/Enter your organisation \(2–160 characters\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Describe your use case in 10–2000 characters/i)).toBeInTheDocument();
    expect(screen.getByText(/Explicit consent is required/i)).toBeInTheDocument();
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(screen.queryByRole('link', { name: /Open email draft to sales@rivicq.com/i })).toBeNull();

    fillValidForm();
    fireEvent.click(screen.getByRole('button', { name: /Prepare beta request email/i }));

    const draft = screen.getByRole('link', { name: /Open email draft to sales@rivicq.com/i });
    const href = draft.getAttribute('href') || '';
    expect(href).toMatch(/^mailto:sales@rivicq\.com\?/);
    expect(decodeURIComponent(href)).toContain('Work email: alex@example.com');
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('posts to the beta intake API when an endpoint is configured and shows received status', async () => {
    const fetchSpy = jest.spyOn(global, 'fetch' as never).mockResolvedValue({
      ok: true,
      status: 201,
      json: async () => ({ id: 'beta-123', status: 'received_pending_review', message: 'Queued for manual review.' }),
    } as never);

    render(<BetaAccessForm endpointBase="https://eaas.example.test/" />);
    fillValidForm();
    fireEvent.click(screen.getByLabelText(/Enterprise control plane/i));
    fireEvent.click(screen.getByRole('button', { name: /Submit beta registration/i }));

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledTimes(1);
    });
    const [url, init] = fetchSpy.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`https://eaas.example.test${BETA_SUBMIT_PATH}`);
    expect(init.method).toBe('POST');
    const payload = JSON.parse(String(init.body));
    expect(payload).toMatchObject({
      name: 'Alex Rivera',
      work_email: 'alex@example.com',
      organisation: 'Acme Security',
      consent: true,
      edition_interest: ['enterprise'],
    });

    expect(await screen.findByRole('heading', { name: /Beta registration received for review/i })).toBeInTheDocument();
    expect(screen.getByText(/received_pending_review/i)).toBeInTheDocument();
    expect(screen.getByText(/beta-123/)).toBeInTheDocument();
  });

  it('never reports success when the intake service fails and keeps the email fallback', async () => {
    jest.spyOn(global, 'fetch' as never).mockResolvedValue({
      ok: false,
      status: 503,
      json: async () => ({ error: { message: 'Intake unavailable' } }),
    } as never);

    render(<BetaAccessForm endpointBase="https://eaas.example.test" />);
    fillValidForm();
    fireEvent.click(screen.getByRole('button', { name: /Submit beta registration/i }));

    expect(await screen.findByText(/Intake unavailable/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Open email draft to sales@rivicq.com/i })).toBeInTheDocument();
    expect(screen.queryByText(/Beta registration received for review/i)).toBeNull();
  });
});
