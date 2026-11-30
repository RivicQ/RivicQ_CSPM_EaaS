import React from 'react';
import { Link as RouterLink, useSearchParams } from 'react-router-dom';
import { Alert, Box, Button, Card, CardContent, Stack, Typography } from '@mui/material';
import { MarkEmailRead } from '@mui/icons-material';
import { useAuth } from '../context/AuthContext';
import AuthChrome from '../components/brand/AuthChrome';
import { ARCHIFY_FONTS, nebulaCardSx, nebulaChipSx } from '../theme/nebulaSurfaces';

const VerifyEmail: React.FC = () => {
  const [params] = useSearchParams();
  const email = params.get('email') || '';
  const { supabaseEnabled, backendReachable } = useAuth();

  return (
    <AuthChrome>
      <Card sx={{ ...nebulaCardSx, mt: 1 }} elevation={0}>
        <CardContent sx={{ p: 4 }}>
          <Stack spacing={2}>
            <MarkEmailRead color="primary" sx={{ fontSize: 40 }} />
            <Typography
              component="h1"
              variant="h4"
              sx={{ fontFamily: ARCHIFY_FONTS.title, fontWeight: 600, letterSpacing: '-0.03em' }}
            >
              Check your inbox
            </Typography>
            <Typography sx={{ color: 'var(--rvq-text-secondary)', lineHeight: 1.6 }}>
              {email ? <>A confirmation link may have been sent to <strong>{email}</strong>.</> : 'Confirm the address you used to register.'}
            </Typography>
            <Box role="note">
              <Box sx={{ ...nebulaChipSx, display: 'inline-flex' }}>
                {supabaseEnabled
                  ? 'Supabase confirmation'
                  : backendReachable
                    ? 'RivicQ Identity · immediate account'
                    : 'Integration pending · no identity backend'}
              </Box>
              <Typography sx={{ color: 'var(--rvq-text-muted)', fontSize: '0.75rem', mt: 0.75 }}>
                This page performs no verification and sends no email.
              </Typography>
            </Box>
            {!backendReachable && !supabaseEnabled && (
              <Alert severity="warning">
                This static build has no identity backend; no confirmation email can be sent from this page.
              </Alert>
            )}
            {backendReachable && !supabaseEnabled && (
              <Alert severity="info">
                RivicQ Identity creates the account immediately. There is no mailbox product on this API — sign in with the password you just set.
              </Alert>
            )}
            {supabaseEnabled && (
              <Alert severity="info">
                This deployment uses Supabase confirmation. We do not generate a fake mailbox. If no email arrives, check spam or contact your operator.
              </Alert>
            )}
            <Button component={RouterLink} to="/login" variant="contained">
              Continue to sign in
            </Button>
          </Stack>
        </CardContent>
      </Card>
    </AuthChrome>
  );
};

export default VerifyEmail;
