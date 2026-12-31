import React from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { Button, Card, CardContent, Stack, Typography } from '@mui/material';
import { ArrowBack, SearchOff } from '@mui/icons-material';
import AuthChrome from '../components/brand/AuthChrome';
import { ARCHIFY_FONTS, nebulaCardSx } from '../theme/nebulaSurfaces';

const NotFound: React.FC = () => (
  <AuthChrome>
    <Card sx={{ ...nebulaCardSx, mt: 1 }} elevation={0}>
      <CardContent sx={{ p: 4 }}>
        <Stack spacing={2}>
          <SearchOff color="primary" sx={{ fontSize: 40 }} />
          <Typography variant="h4" sx={{ fontFamily: ARCHIFY_FONTS.title, fontWeight: 600, letterSpacing: '-0.03em' }}>
            Page not found
          </Typography>
          <Typography color="text.secondary">
            The page you requested does not exist in this RivicQ build. Check the address or return to a known surface.
          </Typography>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
            <Button component={RouterLink} to="/" variant="contained" startIcon={<ArrowBack />}>
              Back to home
            </Button>
            <Button component={RouterLink} to="/dashboard" variant="outlined">
              Open console
            </Button>
          </Stack>
        </Stack>
      </CardContent>
    </Card>
  </AuthChrome>
);

export default NotFound;
