import React from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  IconButton,
  InputAdornment,
  LinearProgress,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import {
  CheckCircle,
  Lock,
  LockReset,
  RadioButtonUnchecked,
  Visibility,
  VisibilityOff,
} from '@mui/icons-material';
import { useAuth } from '../context/AuthContext';
import AuthChrome from './brand/AuthChrome';
import { ARCHIFY_FONTS, NEBULA, nebulaCardSx } from '../theme/nebulaSurfaces';
import { proBlueContainedButtonSx } from '../theme/designSystem';
import {
  characterClassCount,
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
  passwordStrength,
} from '../utils/passwordPolicy';

const ForcePasswordChange: React.FC<{ children: React.ReactElement }> = ({ children }) => {
  const { user, changePassword, logout } = useAuth();
  const [currentPassword, setCurrentPassword] = React.useState('');
  const [nextPassword, setNextPassword] = React.useState('');
  const [confirmPassword, setConfirmPassword] = React.useState('');
  const [showCurrent, setShowCurrent] = React.useState(false);
  const [showNext, setShowNext] = React.useState(false);
  const [showConfirm, setShowConfirm] = React.useState(false);
  const [error, setError] = React.useState('');
  const [busy, setBusy] = React.useState(false);

  if (!user?.mustChangePassword) return children;

  const classes = characterClassCount(nextPassword);
  const strength = passwordStrength(nextPassword);
  const checks = [
    {
      key: 'length',
      label: `At least ${MIN_PASSWORD_LENGTH} characters`,
      met: nextPassword.length >= MIN_PASSWORD_LENGTH,
    },
    {
      key: 'classes',
      label: 'Mix at least three character types',
      met: classes >= 3,
    },
    {
      key: 'different',
      label: 'Different from the current password',
      met: nextPassword.length > 0 && nextPassword !== currentPassword,
    },
    {
      key: 'match',
      label: 'Confirmation matches',
      met: confirmPassword.length > 0 && nextPassword === confirmPassword,
    },
  ];
  const canSubmit = currentPassword.length > 0 && checks.every((check) => check.met) && !busy;

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');

    if (!currentPassword) {
      setError('Enter the current bootstrap password.');
      return;
    }
    if (nextPassword.length < MIN_PASSWORD_LENGTH) {
      setError(`New password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
      return;
    }
    if (nextPassword.length > MAX_PASSWORD_LENGTH) {
      setError(`New password must be at most ${MAX_PASSWORD_LENGTH} characters.`);
      return;
    }
    if (nextPassword.trim() !== nextPassword) {
      setError('New password must not begin or end with whitespace.');
      return;
    }
    if (classes < 3) {
      setError('New password must mix at least three of: lowercase, uppercase, digits, symbols.');
      return;
    }
    if (nextPassword === currentPassword) {
      setError('Choose a password different from the current one.');
      return;
    }
    if (nextPassword !== confirmPassword) {
      setError('New passwords do not match.');
      return;
    }

    setBusy(true);
    try {
      await changePassword(currentPassword, nextPassword);
    } catch (err) {
      const apiError = err as {
        response?: { data?: { message?: string; error?: string } };
        message?: string;
      };
      setError(
        apiError.response?.data?.message
          || apiError.response?.data?.error
          || apiError.message
          || 'Unable to change the password. Try again.',
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthChrome>
      <Stack spacing={2} sx={{ mb: 3 }}>
        <Chip
          label="Action required"
          color="warning"
          variant="outlined"
          size="small"
          sx={{ alignSelf: 'flex-start', fontWeight: 700, letterSpacing: '0.04em' }}
        />
        <Box>
          <Typography sx={{ fontSize: 12, letterSpacing: '0.16em', textTransform: 'uppercase', color: NEBULA.faint }}>
            First-login security
          </Typography>
          <Typography
            variant="h4"
            sx={{ fontFamily: ARCHIFY_FONTS.title, fontWeight: 500, letterSpacing: '-0.04em', mt: 0.5 }}
          >
            Secure your workspace.
          </Typography>
          <Typography color="text.secondary" sx={{ mt: 1.25, maxWidth: 560 }}>
            This administrator still uses the password created at bootstrap. Replace it before the
            workspace will serve any other request.
          </Typography>
        </Box>
      </Stack>

      <Card sx={{ ...nebulaCardSx, width: '100%' }} elevation={0}>
        <CardContent sx={{ p: { xs: 3, md: 4 } }}>
          <Stack spacing={2.5} component="form" onSubmit={submit} noValidate>
            <Box
              sx={{
                p: 2,
                borderRadius: 2,
                border: 1,
                borderColor: 'var(--rvq-border)',
                bgcolor: 'var(--rvq-surface-raised)',
              }}
            >
              <Typography sx={{ fontSize: 11, letterSpacing: '0.14em', textTransform: 'uppercase', color: NEBULA.faint }}>
                Signed in as
              </Typography>
              <Typography sx={{ mt: 0.4, fontWeight: 700, wordBreak: 'break-word' }}>{user.email}</Typography>
            </Box>

            <Alert severity="info" sx={{ alignItems: 'flex-start' }}>
              Use {MIN_PASSWORD_LENGTH}–{MAX_PASSWORD_LENGTH} characters and mix at least three of:
              lowercase, uppercase, digits, symbols. This password is never stored in the browser.
            </Alert>

            {error && (
              <Alert severity="error" role="alert">
                {error}
              </Alert>
            )}

            <TextField
              label="Current password"
              type={showCurrent ? 'text' : 'password'}
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
              autoComplete="current-password"
              autoFocus
              required
              fullWidth
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <Lock fontSize="small" />
                  </InputAdornment>
                ),
                endAdornment: (
                  <InputAdornment position="end">
                    <IconButton
                      type="button"
                      edge="end"
                      aria-label={showCurrent ? 'Hide current password' : 'Show current password'}
                      onClick={() => setShowCurrent((value) => !value)}
                    >
                      {showCurrent ? <VisibilityOff /> : <Visibility />}
                    </IconButton>
                  </InputAdornment>
                ),
              }}
            />

            <Box>
              <TextField
                label="New password"
                type={showNext ? 'text' : 'password'}
                value={nextPassword}
                onChange={(event) => setNextPassword(event.target.value)}
                autoComplete="new-password"
                required
                fullWidth
                inputProps={{ 'aria-describedby': 'password-requirements' }}
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start">
                      <LockReset fontSize="small" />
                    </InputAdornment>
                  ),
                  endAdornment: (
                    <InputAdornment position="end">
                      <IconButton
                        type="button"
                        edge="end"
                        aria-label={showNext ? 'Hide new password' : 'Show new password'}
                        onClick={() => setShowNext((value) => !value)}
                      >
                        {showNext ? <VisibilityOff /> : <Visibility />}
                      </IconButton>
                    </InputAdornment>
                  ),
                }}
              />
              {nextPassword && (
                <Stack direction="row" spacing={1} alignItems="center" sx={{ mt: 1 }}>
                  <LinearProgress
                    variant="determinate"
                    value={strength.percent}
                    color={strength.color}
                    aria-label={`Password strength: ${strength.label}`}
                    sx={{ flexGrow: 1, height: 6, borderRadius: 3 }}
                  />
                  <Typography variant="caption" color={`${strength.color}.main`} sx={{ fontWeight: 700, minWidth: 58, textAlign: 'right' }}>
                    {strength.label}
                  </Typography>
                </Stack>
              )}
            </Box>

            <TextField
              label="Confirm new password"
              type={showConfirm ? 'text' : 'password'}
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              autoComplete="new-password"
              required
              fullWidth
              error={Boolean(confirmPassword && nextPassword !== confirmPassword)}
              helperText={
                confirmPassword && nextPassword !== confirmPassword
                  ? 'Passwords do not match'
                  : 'Re-enter the new password exactly.'
              }
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <Lock fontSize="small" />
                  </InputAdornment>
                ),
                endAdornment: (
                  <InputAdornment position="end">
                    <IconButton
                      type="button"
                      edge="end"
                      aria-label={showConfirm ? 'Hide confirmation' : 'Show confirmation'}
                      onClick={() => setShowConfirm((value) => !value)}
                    >
                      {showConfirm ? <VisibilityOff /> : <Visibility />}
                    </IconButton>
                  </InputAdornment>
                ),
              }}
            />

            <Box
              id="password-requirements"
              component="ul"
              aria-label="Password requirements"
              sx={{ listStyle: 'none', p: 0, m: 0, display: 'grid', gap: 0.75 }}
            >
              {checks.map((check) => (
                <Stack
                  key={check.key}
                  component="li"
                  direction="row"
                  spacing={1}
                  alignItems="center"
                  sx={{ color: check.met ? 'success.main' : 'text.secondary' }}
                >
                  {check.met ? <CheckCircle fontSize="small" /> : <RadioButtonUnchecked fontSize="small" />}
                  <Typography variant="body2">{check.label}</Typography>
                </Stack>
              ))}
            </Box>

            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
              <Button
                type="submit"
                variant="contained"
                size="large"
                disabled={!canSubmit}
                startIcon={busy ? <CircularProgress size={16} color="inherit" /> : <LockReset />}
                sx={{ py: 1.2, ...proBlueContainedButtonSx }}
              >
                {busy ? 'Updating password…' : 'Update password'}
              </Button>
              <Button type="button" variant="outlined" size="large" onClick={() => logout()} sx={{ py: 1.2 }}>
                Sign out
              </Button>
            </Stack>
          </Stack>
        </CardContent>
      </Card>
    </AuthChrome>
  );
};

export default ForcePasswordChange;
