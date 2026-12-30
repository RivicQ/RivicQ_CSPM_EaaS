import React from 'react';
import {
  Alert,
  Box,
  Button,
  Checkbox,
  FormControl,
  FormControlLabel,
  FormGroup,
  FormHelperText,
  FormLabel,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { NEBULA } from '../../theme/nebulaSurfaces';

export const BETA_EDITION_OPTIONS = [
  { value: 'community', label: 'Community (Apache-2.0)' },
  { value: 'enterprise', label: 'Enterprise control plane' },
  { value: 'eaas_api', label: 'EaaS sandbox API' },
  { value: 'open_source_cloud', label: 'Open-source cloud / self-hosted' },
] as const;

export const BETA_DEPLOYMENT_OPTIONS = [
  { value: 'saas', label: 'Hosted / SaaS' },
  { value: 'self_hosted', label: 'Self-hosted' },
  { value: 'private_cloud', label: 'Private cloud' },
  { value: 'on_premises', label: 'On-premises' },
] as const;

export const BETA_INTEGRATION_OPTIONS = [
  { value: 'ai', label: 'AI systems' },
  { value: 'quantum', label: 'Quantum / PQC' },
  { value: 'hardware_hsm', label: 'Hardware / HSM' },
  { value: 'wireless', label: 'Wireless' },
  { value: 'cloud_cspm', label: 'Cloud CSPM' },
] as const;

type BetaOption = { value: string; label: string };

type BetaFormState = {
  name: string;
  workEmail: string;
  organisation: string;
  role: string;
  useCase: string;
  editionInterest: string[];
  deployments: string[];
  integrations: string[];
  consent: boolean;
};

type BetaField = 'name' | 'workEmail' | 'organisation' | 'role' | 'useCase' | 'consent';

const INITIAL_FORM: BetaFormState = {
  name: '',
  workEmail: '',
  organisation: '',
  role: '',
  useCase: '',
  editionInterest: [],
  deployments: [],
  integrations: [],
  consent: false,
};

export const BETA_SUBMIT_PATH = '/api/beta/v1/registrations';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const validate = (form: BetaFormState): Partial<Record<BetaField, string>> => {
  const errors: Partial<Record<BetaField, string>> = {};
  const name = form.name.trim();
  const email = form.workEmail.trim().toLowerCase();
  const organisation = form.organisation.trim();
  const useCase = form.useCase.trim();

  if (name.length < 2 || name.length > 120) errors.name = 'Enter your name (2–120 characters).';
  if (!EMAIL_PATTERN.test(email)) errors.workEmail = 'Enter a valid work email address.';
  if (organisation.length < 2 || organisation.length > 160) {
    errors.organisation = 'Enter your organisation (2–160 characters).';
  }
  if (form.role.trim().length > 120) errors.role = 'Keep role under 120 characters.';
  if (useCase.length < 10 || useCase.length > 2000) {
    errors.useCase = 'Describe your use case in 10–2000 characters.';
  }
  if (!form.consent) errors.consent = 'Explicit consent is required to submit a beta registration.';
  return errors;
};

const buildPayload = (form: BetaFormState) => ({
  name: form.name.trim(),
  work_email: form.workEmail.trim().toLowerCase(),
  organisation: form.organisation.trim(),
  role: form.role.trim(),
  use_case: form.useCase.trim(),
  edition_interest: form.editionInterest,
  deployments: form.deployments,
  integrations: form.integrations,
  consent: form.consent,
});

const buildMailto = (form: BetaFormState): string => {
  const labelFor = (options: readonly BetaOption[], values: string[]) =>
    values.map((value) => options.find((option) => option.value === value)?.label || value).join(', ') || 'Not specified';
  const body = [
    `Name: ${form.name.trim()}`,
    `Work email: ${form.workEmail.trim().toLowerCase()}`,
    `Organisation: ${form.organisation.trim()}`,
    `Role: ${form.role.trim() || 'Not specified'}`,
    `Use case: ${form.useCase.trim()}`,
    `Edition interest: ${labelFor(BETA_EDITION_OPTIONS, form.editionInterest)}`,
    `Deployments: ${labelFor(BETA_DEPLOYMENT_OPTIONS, form.deployments)}`,
    `Integrations: ${labelFor(BETA_INTEGRATION_OPTIONS, form.integrations)}`,
    'Consent to be contacted about beta access: yes',
  ].join('\n');
  return `mailto:sales@rivicq.com?subject=${encodeURIComponent('RivicQ beta access request')}&body=${encodeURIComponent(body)}`;
};

const CheckboxGroup: React.FC<{
  legend: string;
  options: readonly BetaOption[];
  selected: string[];
  onChange: (next: string[]) => void;
  helper?: string;
}> = ({ legend, options, selected, onChange, helper }) => {
  const toggle = (value: string) => {
    onChange(selected.includes(value) ? selected.filter((item) => item !== value) : [...selected, value]);
  };
  return (
    <FormControl component="fieldset" fullWidth>
      <FormLabel component="legend" sx={{ color: NEBULA.text, fontSize: '0.8125rem', fontWeight: 600, mb: 0.5 }}>
        {legend}
      </FormLabel>
      <FormGroup row sx={{ gap: 0.5 }}>
        {options.map((option) => (
          <FormControlLabel
            key={option.value}
            control={
              <Checkbox
                size="small"
                checked={selected.includes(option.value)}
                onChange={() => toggle(option.value)}
                inputProps={{ 'aria-label': `${legend}: ${option.label}` }}
              />
            }
            label={<Typography sx={{ fontSize: '0.8125rem', color: NEBULA.muted }}>{option.label}</Typography>}
            sx={{ minWidth: { xs: '100%', sm: 170 }, mr: 1 }}
          />
        ))}
      </FormGroup>
      {helper && <FormHelperText sx={{ color: NEBULA.faint, mx: 0 }}>{helper}</FormHelperText>}
    </FormControl>
  );
};

export type BetaAccessFormProps = {
  /** Override for tests; production reads REACT_APP_EAAS_API_URL. */
  endpointBase?: string;
};

const BetaAccessForm: React.FC<BetaAccessFormProps> = ({ endpointBase }) => {
  const configuredBase = (
    endpointBase !== undefined ? endpointBase : process.env.REACT_APP_EAAS_API_URL || ''
  ).replace(/\/+$/, '');
  const isLiveIntake = Boolean(configuredBase);

  const [form, setForm] = React.useState<BetaFormState>(INITIAL_FORM);
  const [errors, setErrors] = React.useState<Partial<Record<BetaField, string>>>({});
  const [submitting, setSubmitting] = React.useState(false);
  const [apiError, setApiError] = React.useState('');
  const [mailtoHref, setMailtoHref] = React.useState('');
  const [receipt, setReceipt] = React.useState<{ id?: string; status?: string; message: string } | null>(null);

  const resetMessages = () => {
    setApiError('');
    setMailtoHref('');
  };

  const update = <K extends keyof BetaFormState>(key: K, value: BetaFormState[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
    if (key in errors) {
      setErrors((current) => ({ ...current, [key]: undefined }));
    }
    resetMessages();
  };

  const prepareEmailFallback = () => {
    setMailtoHref(buildMailto(form));
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    resetMessages();
    const nextErrors = validate(form);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    if (!isLiveIntake) {
      prepareEmailFallback();
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch(`${configuredBase}${BETA_SUBMIT_PATH}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildPayload(form)),
      });

      let payload: any = null;
      try {
        payload = await response.json();
      } catch {
        payload = null;
      }

      if (!response.ok) {
        const message =
          payload?.error?.message ||
          (response.status === 409
            ? 'A beta registration already exists for this work email. Contact sales@rivicq.com if you need to update it.'
            : `The beta intake service returned HTTP ${response.status}. Nothing was stored from this page.`);
        setApiError(message);
        setMailtoHref(buildMailto(form));
        return;
      }

      setReceipt({
        id: payload?.id,
        status: payload?.status || 'received_pending_review',
        message:
          payload?.message ||
          'Registration received and stored for review. This is not an invitation or approval.',
      });
      setForm(INITIAL_FORM);
    } catch {
      setApiError(
        'Could not reach the beta intake service. Nothing was stored. You can email the request to sales@rivicq.com instead.',
      );
      setMailtoHref(buildMailto(form));
    } finally {
      setSubmitting(false);
    }
  };

  if (receipt) {
    return (
      <Box
        role="status"
        sx={{ p: { xs: 2, md: 3 }, borderRadius: 3, border: '1px solid', borderColor: NEBULA.lineHi, bgcolor: NEBULA.panel }}
      >
        <Typography component="h3" sx={{ fontWeight: 700, fontSize: '1.1rem', color: NEBULA.text, mb: 1 }}>
          Beta registration received for review
        </Typography>
        <Alert severity="info" sx={{ mb: 2 }}>
          Status: <strong>{receipt.status}</strong>. {receipt.message}
        </Alert>
        {receipt.id && (
          <Typography sx={{ color: NEBULA.muted, fontSize: '0.8125rem', mb: 1.5, wordBreak: 'break-all' }}>
            Reference: <code>{receipt.id}</code>
          </Typography>
        )}
        <Typography sx={{ color: NEBULA.muted, fontSize: '0.8125rem', mb: 2 }}>
          No email was sent by this site. Keep this status as <code>pending review</code> until RivicQ contacts you
          through sales@rivicq.com.
        </Typography>
        <Button
          variant="outlined"
          onClick={() => {
            setReceipt(null);
            setErrors({});
            resetMessages();
          }}
          sx={{ color: NEBULA.text, borderColor: NEBULA.lineHi }}
        >
          Submit another registration
        </Button>
      </Box>
    );
  }

  return (
    <Box component="form" noValidate onSubmit={(event) => { void handleSubmit(event); }}>
      <Alert
        severity="info"
        sx={{
          mb: 2.5,
          bgcolor: NEBULA.raised,
          color: NEBULA.muted,
          border: '1px solid',
          borderColor: NEBULA.line,
          '& .MuiAlert-icon': { color: NEBULA.accentSoft },
        }}
      >
        {isLiveIntake
          ? 'Beta intake is connected. Submissions are stored as received_pending_review for manual review; no email is sent and this is not an approval.'
          : 'Beta intake is not connected on this static build. The form validates locally and prepares an email to sales@rivicq.com; nothing is sent or stored by this site.'}
      </Alert>

      {apiError && (
        <Alert role="alert" severity="error" sx={{ mb: 2 }}>
          {apiError}
        </Alert>
      )}
      {mailtoHref && (
        <Alert severity="warning" sx={{ mb: 2 }}>
          <Typography sx={{ fontSize: '0.875rem', mb: 1 }}>
            Your request was not submitted to a service. Open your email app to send it to sales@rivicq.com, or copy the
            details manually.
          </Typography>
          <Button variant="contained" size="small" href={mailtoHref} sx={{ textTransform: 'none' }}>
            Open email draft to sales@rivicq.com
          </Button>
        </Alert>
      )}

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 2 }}>
        <TextField
          id="beta-name"
          label="Full name"
          value={form.name}
          onChange={(event) => update('name', event.target.value)}
          error={Boolean(errors.name)}
          helperText={errors.name || '2–120 characters'}
          required
          fullWidth
          inputProps={{ maxLength: 120, autoComplete: 'name' }}
        />
        <TextField
          id="beta-work-email"
          label="Work email"
          type="email"
          value={form.workEmail}
          onChange={(event) => update('workEmail', event.target.value)}
          error={Boolean(errors.workEmail)}
          helperText={errors.workEmail || 'Used only to review and contact you about beta access.'}
          required
          fullWidth
          inputProps={{ maxLength: 254, autoComplete: 'email' }}
        />
        <TextField
          id="beta-organisation"
          label="Organisation"
          value={form.organisation}
          onChange={(event) => update('organisation', event.target.value)}
          error={Boolean(errors.organisation)}
          helperText={errors.organisation || '2–160 characters'}
          required
          fullWidth
          inputProps={{ maxLength: 160, autoComplete: 'organization' }}
        />
        <TextField
          id="beta-role"
          label="Role (optional)"
          value={form.role}
          onChange={(event) => update('role', event.target.value)}
          error={Boolean(errors.role)}
          helperText={errors.role || 'For example: Security Architect, Platform Engineer'}
          fullWidth
          inputProps={{ maxLength: 120, autoComplete: 'organization-title' }}
        />
        <Box sx={{ gridColumn: { xs: '1 / -1' } }}>
          <TextField
            id="beta-use-case"
            label="Use case"
            value={form.useCase}
            onChange={(event) => update('useCase', event.target.value)}
            error={Boolean(errors.useCase)}
            helperText={errors.useCase || `${form.useCase.trim().length}/2000 characters (minimum 10)`}
            required
            fullWidth
            multiline
            minRows={4}
            inputProps={{ maxLength: 2000 }}
          />
        </Box>
        <Box sx={{ gridColumn: { xs: '1 / -1' } }}>
          <CheckboxGroup
            legend="Edition interest"
            options={BETA_EDITION_OPTIONS}
            selected={form.editionInterest}
            onChange={(next) => update('editionInterest', next)}
            helper="Optional. Select every surface you want to evaluate."
          />
        </Box>
        <CheckboxGroup
          legend="Expected deployment"
          options={BETA_DEPLOYMENT_OPTIONS}
          selected={form.deployments}
          onChange={(next) => update('deployments', next)}
          helper="Optional."
        />
        <CheckboxGroup
          legend="Integrations of interest"
          options={BETA_INTEGRATION_OPTIONS}
          selected={form.integrations}
          onChange={(next) => update('integrations', next)}
          helper="Optional. Availability varies and is not implied by selection."
        />
        <Box sx={{ gridColumn: { xs: '1 / -1' } }}>
          <FormControl error={Boolean(errors.consent)}>
            <FormControlLabel
              control={
                <Checkbox
                  checked={form.consent}
                  onChange={(event) => update('consent', event.target.checked)}
                  inputProps={{ 'aria-label': 'Consent to be contacted about beta access' }}
                />
              }
              label={
                <Typography sx={{ fontSize: '0.8125rem', color: NEBULA.muted }}>
                  I consent to RivicQ contacting me about this beta request. I understand this site is a static demo and
                  a submission is not an invitation or a contract.
                </Typography>
              }
            />
            {errors.consent && <FormHelperText sx={{ mx: 0 }}>{errors.consent}</FormHelperText>}
          </FormControl>
        </Box>
      </Box>

      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} alignItems={{ sm: 'center' }} sx={{ mt: 2.5 }}>
        <Button
          type="submit"
          variant="contained"
          size="large"
          disabled={submitting}
          sx={{ bgcolor: NEBULA.accent, color: '#ffffff', '&:hover': { bgcolor: NEBULA.accentSoft }, textTransform: 'none', px: 3 }}
        >
          {submitting
            ? 'Submitting…'
            : isLiveIntake
              ? 'Submit beta registration'
              : 'Prepare beta request email'}
        </Button>
        <Typography sx={{ color: NEBULA.faint, fontSize: '0.75rem', lineHeight: 1.5 }}>
          Required fields are validated against the same limits as the beta API. No payment details are requested.
        </Typography>
      </Stack>
    </Box>
  );
};

export default BetaAccessForm;
