import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Box,
  Button,
  Container,
  Divider,
  Drawer,
  IconButton,
  List,
  ListItemButton,
  ListItemText,
  Stack,
} from '@mui/material';
import { Close, Menu as MenuIcon } from '@mui/icons-material';
import BrandLogo from '../BrandLogo';
import ArchifySurface from './ArchifySurface';
import ThemeToggle from '../../theme/ThemeToggle';
import { useThemeMode } from '../../theme/ThemeContext';
import { NEBULA } from '../../theme/nebulaSurfaces';
import { websiteCtaSx, websiteOutlineCtaSx } from '../../theme/websiteChrome';

type SectionLink = { label: string; target: string; external?: boolean };

export const PRIMARY_LINKS: readonly SectionLink[] = [
  { label: 'Home', target: '#home' },
  { label: 'Platform', target: '#platform' },
  { label: 'How It Works', target: '#walkthrough' },
  { label: 'Architecture', target: '#architecture' },
  { label: 'Cloud & Enterprise', target: '#cloud-enterprise' },
  { label: 'Open Source', target: '#open-source' },
  { label: 'Documentation', target: 'docs/index.html', external: true },
  { label: 'Pricing', target: '/pricing' },
];

const scrollToId = (id: string) => {
  const el = document.getElementById(id);
  if (el) {
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
};

const SiteHeader: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { mode, toggleMode } = useThemeMode();
  const [mobileOpen, setMobileOpen] = React.useState(false);

  const closeMobile = () => setMobileOpen(false);

  const go = (to: string) => {
    closeMobile();
    if (to.startsWith('#')) {
      if (location.pathname === '/') {
        scrollToId(to.slice(1));
      } else {
        navigate('/', { state: { scrollTo: to.slice(1) } });
      }
      return;
    }
    navigate(to);
  };

  const staticHref = (target: string) => `${process.env.PUBLIC_URL || ''}/${target.replace(/^\//, '')}`;

  const renderDesktopLink = (link: SectionLink) => {
    if (link.external) {
      return (
        <Button
          key={link.label}
          size="small"
          href={staticHref(link.target)}
          sx={{ color: 'text.primary', fontWeight: 500, textTransform: 'none' }}
        >
          {link.label}
        </Button>
      );
    }
    return (
      <Button
        key={link.label}
        size="small"
        onClick={() => go(link.target)}
        sx={{ color: 'text.primary', fontWeight: 500, textTransform: 'none', whiteSpace: 'nowrap' }}
      >
        {link.label}
      </Button>
    );
  };

  const renderMobileLink = (link: SectionLink) => {
    if (link.external) {
      return (
        <ListItemButton
          key={link.label}
          component="a"
          href={staticHref(link.target)}
          onClick={closeMobile}
          sx={{ color: 'text.primary' }}
        >
          <ListItemText primary={link.label} />
        </ListItemButton>
      );
    }
    return (
      <ListItemButton key={link.label} onClick={() => go(link.target)} sx={{ color: 'text.primary' }}>
        <ListItemText primary={link.label} />
      </ListItemButton>
    );
  };

  return (
    <>
      <Box sx={{ height: 3, bgcolor: 'primary.main', position: 'sticky', top: 0, zIndex: 31 }} />
      <Box
        component="header"
        sx={{
          position: 'sticky',
          top: 3,
          zIndex: 30,
          bgcolor: NEBULA.ink,
          borderBottom: '1px solid',
          borderColor: NEBULA.line,
        }}
      >
        <Container maxWidth="xl" sx={{ py: 1.1 }}>
          <Box sx={{ mb: 0.75 }}>
            <ArchifySurface placement="rail" variant="public" />
          </Box>
          <Stack direction="row" justifyContent="space-between" alignItems="center" spacing={1.5}>
            <Box
              component="button"
              type="button"
              aria-label="RivicQ home"
              onClick={() => go(location.pathname === '/' ? '#home' : '/')}
              sx={{
                border: 'none',
                background: 'none',
                p: 0,
                m: 0,
                cursor: 'pointer',
                display: 'block',
                borderRadius: 1,
                '&:focus-visible': { outline: `2px solid ${NEBULA.accentSoft}`, outlineOffset: 2 },
              }}
            >
              <BrandLogo dark={mode === 'dark'} />
            </Box>

            <Stack
              component="nav"
              aria-label="Primary navigation"
              direction="row"
              spacing={0.25}
              alignItems="center"
              sx={{ display: { xs: 'none', lg: 'flex' }, flex: 1, justifyContent: 'center' }}
            >
              {PRIMARY_LINKS.map(renderDesktopLink)}
            </Stack>

            <Stack direction="row" spacing={1} alignItems="center">
              <ThemeToggle mode={mode} onToggle={toggleMode} compact />
              <Button
                size="small"
                variant="outlined"
                onClick={() => go('/dashboard')}
                sx={{
                  ...websiteOutlineCtaSx(mode === 'dark'),
                  display: { xs: 'none', sm: 'inline-flex' },
                  whiteSpace: 'nowrap',
                }}
              >
                Console Access
              </Button>
              <Button
                size="small"
                variant="contained"
                onClick={() => go('/beta')}
                sx={{ ...websiteCtaSx, display: { xs: 'none', sm: 'inline-flex' }, whiteSpace: 'nowrap' }}
              >
                Beta Access
              </Button>
              <IconButton
                size="small"
                aria-label="Open navigation menu"
                aria-haspopup="dialog"
                aria-expanded={mobileOpen}
                onClick={() => setMobileOpen(true)}
                sx={{ display: { xs: 'inline-flex', lg: 'none' }, color: 'text.primary' }}
              >
                <MenuIcon />
              </IconButton>
            </Stack>
          </Stack>
        </Container>
      </Box>

      <Drawer
        anchor="right"
        open={mobileOpen}
        onClose={closeMobile}
        PaperProps={{
          sx: {
            width: { xs: 'min(88vw, 340px)', sm: 360 },
            bgcolor: NEBULA.ink,
            color: NEBULA.text,
            borderLeft: '1px solid',
            borderColor: NEBULA.line,
          },
        }}
      >
        <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ px: 2, py: 1.5 }}>
          <BrandLogo dark={mode === 'dark'} />
          <IconButton size="small" aria-label="Close navigation menu" onClick={closeMobile} sx={{ color: 'text.primary' }}>
            <Close />
          </IconButton>
        </Stack>
        <Divider sx={{ borderColor: NEBULA.line }} />
        <List component="nav" aria-label="Mobile navigation" sx={{ py: 1 }}>
          {PRIMARY_LINKS.map(renderMobileLink)}
        </List>
        <Divider sx={{ borderColor: NEBULA.line }} />
        <Stack spacing={1.25} sx={{ p: 2 }}>
          <Button fullWidth variant="outlined" onClick={() => go('/dashboard')} sx={websiteOutlineCtaSx(mode === 'dark')}>
            Console Access
          </Button>
          <Button fullWidth variant="contained" onClick={() => go('/beta')} sx={websiteCtaSx}>
            Beta Access
          </Button>
          <Button
            fullWidth
            variant="text"
            href={staticHref('docs/index.html')}
            sx={{ color: NEBULA.muted, textTransform: 'none' }}
          >
            Documentation
          </Button>
        </Stack>
      </Drawer>
    </>
  );
};

export default SiteHeader;
