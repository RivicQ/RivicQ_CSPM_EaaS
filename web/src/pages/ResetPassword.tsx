import React from 'react';
import { Link as RouterLink, useNavigate } from 'react-router-dom';
import { Alert, Box, Button, Card, CardContent, Stack, TextField, Typography } from '@mui/material';
import { ArrowBack, Lock } from '@mui/icons-material';
import { authService } from '../services/api';
import { useAuth } from '../context/AuthContext';
import AuthChrome from '../components/brand/AuthChrome';
import { ARCHIFY_FONTS, nebulaCardSx, nebulaChipSx } from '../theme/nebulaSurfaces';

const cardSx = {
  ...nebulaCardSx,
  mt: 1,
};

const ResetPassword: React.FC = () => {
  const navigate = useNavigate();
  const { backendReachable } = useAuth();
  const [token, setToken] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [confirm, setConfirm] = React.useState('');
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState('');
  const [done, setDone] = React.useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (password !== confirm) {
      setError('Passwords do not match.');
      return;
    }
    if (!backendReachable) {
      setError('Password reset requires the RivicQ API.');
      return;
    }
    setLoading(true);
    try {
      await authService.resetPassword(token, password);
      setDone(true);
    } catch (err: any) {
      setError(err?.response?.data?.error || err?.message || 'Reset failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthChrome>
      <Card sx={cardSx} elevation={0}>
        <CardContent sx={{ p: 4 }}>
          <Typography
            component="h1"
            variant="h4"
            sx={{ fontFamily: ARCHIFY_FONTS.title, fontWeight: 600, letterSpacing: '-0.03em' }}
          >
            Set a new password
          </Typography>
          <Typography sx={{ color: 'var(--rvq-text-secondary)', mt: 1, mb: 2, lineHeight: 1.6 }}>
            Enter the reset token provided by your operator. Tokens expire in 30 minutes, are single-use, and must be submitted in this form (not in the URL).
          </Typography>
          <Box role="note" sx={{ mb: 3 }}>
            <Box sx={{ ...nebulaChipSx, display: 'inline-flex' }}>
              {backendReachable ? 'API-backed · no mailbox product' : 'Integration pending · API required'}
            </Box>
          </Box>
          {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
          {done ? (
            <Stack spacing={2}>
              <Alert severity="success">Password updated. Sign in with the new password.</Alert>
              <Button variant="contained" onClick={() => navigate('/login', { replace: true })}>
                Go to sign in
              </Button>
            </Stack>
          ) : (
            <form onSubmit={submit}>
              <Stack spacing={2}>
                <TextField
                  label="Reset token"
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  fullWidth
                  required
                />
                <TextField
                  label="New password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  InputProps={{ startAdornment: <Lock sx={{ mr: 1, color: 'text.secondary' }} /> }}
                  fullWidth
                  required
                />
                <TextField
                  label="Confirm password"
                  type="password"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  fullWidth
                  required
                />
                <Button type="submit" variant="contained" disabled={loading || !token}>
                  {loading ? 'Please wait…' : 'Update password'}
                </Button>
                <Button component={RouterLink} to="/forgot-password" startIcon={<ArrowBack />} variant="text">
                  Request a new token
                </Button>
              </Stack>
            </form>
          )}
        </CardContent>
      </Card>
    </AuthChrome>
  );
};

export default ResetPassword;
