import React from 'react';
import { Link, useSearchParams, useNavigate } from 'react-router-dom';
import { Alert, Button, CircularProgress, Container, Stack, Typography } from '@mui/material';
import { useAuth } from '../context/AuthContext';
import { authService } from '../services/api';
import { normalizeEdition } from '../config/editions';
import AuthChrome from '../components/brand/AuthChrome';
import { nebulaPanelSx } from '../theme/nebulaSurfaces';

const OAuthCallback: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { persistAuth } = useAuth();
  const [error, setError] = React.useState('');

  React.useEffect(() => {
    const decode = (value: string | null) => {
      if (!value) return '';
      try {
        return decodeURIComponent(value);
      } catch {
        return value;
      }
    };

    const provider = (searchParams.get('provider') || '').toLowerCase();
    const providerLabel = provider === 'github' ? 'GitHub' : 'Google';
    const oauthError = searchParams.get('error');
    if (oauthError) {
      const description = decode(searchParams.get('error_description')) || oauthError;
      if (oauthError === 'redirect_uri_mismatch') {
        const status = provider === 'github' ? authService.githubStatus() : authService.googleStatus();
        status
          .then((resp) => {
            const uri = resp.data?.redirect_uri;
            setError(
              uri
                ? `${providerLabel} OAuth redirect URI mismatch. Add this exact URI in the ${providerLabel} OAuth app settings:\n${uri}`
                : `${providerLabel} OAuth redirect URI mismatch (${description}).`
            );
          })
          .catch(() => setError(`${providerLabel} OAuth redirect URI mismatch (${description}).`));
        return;
      }
      setError(description);
      return;
    }

    const exchangeCode = searchParams.get('exchange_code') || searchParams.get('code');
    const state = searchParams.get('state');

    const finish = async () => {
      if (exchangeCode && state) {
        try {
          let resp;
          if (provider === 'github') {
            resp = await authService.githubExchange({ exchange_code: exchangeCode, state });
          } else {
            resp = await authService.googleExchange({ exchange_code: exchangeCode, state });
          }
          const data = resp.data;
          await persistAuth({
            access_token: data.access_token,
            refresh_token: data.refresh_token || null,
            user: data.user ? {
              id: data.user.id,
              name: decode(data.user.name),
              email: decode(data.user.email),
              role: data.user.role || 'viewer',
            } : { id: 'loading', name: 'Loading...', email: '', role: 'viewer' },
            edition: normalizeEdition(data.edition),
          });
          navigate('/dashboard', { replace: true });
        } catch (err: any) {
          setError(err?.response?.data?.error || err?.message || 'Sign-in failed');
        }
        return;
      }

      setError('Missing exchange code. Please try signing in again.');
    };

    finish();
  }, [searchParams, navigate, persistAuth]);

  if (error) {
    return (
      <AuthChrome>
        <Stack spacing={2}>
          <Typography component="h1" variant="h5">Sign-in could not be completed</Typography>
          <Alert severity="error" sx={{ ...nebulaPanelSx, borderColor: 'error.main' }}>{error}</Alert>
          <Button
            component={Link}
            to="/login"
            variant="contained"
            sx={{ alignSelf: 'flex-start', textTransform: 'none' }}
          >
            Return to sign in
          </Button>
        </Stack>
      </AuthChrome>
    );
  }

  return (
    <AuthChrome>
      <Container maxWidth="sm" sx={{ ...nebulaPanelSx, textAlign: 'center', p: 4 }} disableGutters>
        <CircularProgress size={48} sx={{ mb: 2 }} />
        <Typography component="h1" variant="h5">Completing authentication...</Typography>
        <Typography variant="body2" color="text.secondary">
          Redirecting to your workspace
        </Typography>
      </Container>
    </AuthChrome>
  );
};

export default OAuthCallback;
