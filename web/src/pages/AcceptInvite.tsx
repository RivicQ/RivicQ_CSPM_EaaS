import React from 'react';
import { Link as RouterLink, useNavigate, useSearchParams } from 'react-router-dom';
import { Alert, Button, Card, CardContent, Stack, TextField, Typography } from '@mui/material';
import { ArrowBack, Lock } from '@mui/icons-material';
import { authService } from '../services/api';
import { useAuth } from '../context/AuthContext';
import AuthChrome from '../components/brand/AuthChrome';
import { ARCHIFY_FONTS, nebulaCardSx } from '../theme/nebulaSurfaces';

const AcceptInvite: React.FC = () => {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { backendReachable } = useAuth();
  const [token, setToken] = React.useState(params.get('token') || '');
  const [password, setPassword] = React.useState('');
  const [confirm, setConfirm] = React.useState('');
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState('');
  const [done, setDone] = React.useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    if (password.length < 12) {
      setError('Password must be at least 12 characters.');
      return;
    }
    if (password !== confirm) {
      setError('Passwords do not match.');
      return;
    }
    if (!backendReachable) {
      setError('Accepting an invitation requires the RivicQ API.');
      return;
    }
    setLoading(true);
    try {
      await authService.acceptInvite(token, password);
      setDone(true);
    } catch (err: any) {
      setError(err?.response?.data?.error || err?.message || 'Invitation could not be accepted');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthChrome>
      <Card sx={{ ...nebulaCardSx, mt: 1 }} elevation={0}>
        <CardContent sx={{ p: 4 }}>
          <Typography component="h1" variant="h4" sx={{ fontFamily: ARCHIFY_FONTS.title, fontWeight: 600, letterSpacing: '-0.03em' }}>
            Accept your invitation
          </Typography>
          <Typography color="text.secondary" sx={{ mt: 1, mb: 3 }}>
            Set a password for your workspace account. The invitation token is single-use and expires automatically.
          </Typography>
          {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
          {done ? (
            <Stack spacing={2}>
              <Alert severity="success">Invitation accepted. Sign in with your new password.</Alert>
              <Button variant="contained" onClick={() => navigate('/login', { replace: true })}>
                Go to sign in
              </Button>
            </Stack>
          ) : (
            <form onSubmit={submit}>
              <Stack spacing={2}>
                <TextField
                  label="Invitation token"
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  fullWidth
                  required
                />
                <TextField
                  label="Password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  InputProps={{ startAdornment: <Lock sx={{ mr: 1, color: 'text.secondary' }} /> }}
                  helperText="At least 12 characters, mixing three of: lowercase, uppercase, digits, symbols."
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
                  {loading ? 'Please wait…' : 'Accept invitation'}
                </Button>
                <Button component={RouterLink} to="/login" startIcon={<ArrowBack />} variant="text">
                  Back to sign in
                </Button>
              </Stack>
            </form>
          )}
        </CardContent>
      </Card>
    </AuthChrome>
  );
};

export default AcceptInvite;
