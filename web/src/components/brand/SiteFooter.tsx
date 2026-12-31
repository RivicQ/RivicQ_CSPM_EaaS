import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Box, Button, Container, Divider, Stack, Typography } from '@mui/material';
import { GitHub, MailOutline } from '@mui/icons-material';
import BrandLogo from '../BrandLogo';
import TrademarkNotice from '../TrademarkNotice';
import { useThemeMode } from '../../theme/ThemeContext';
import { NEBULA, ARCHIFY_FONTS } from '../../theme/nebulaSurfaces';

type FooterLink = { label: string; target: string; external?: boolean };

const COLUMNS: { title: string; links: FooterLink[] }[] = [
  {
    title: 'Platform',
    links: [
      { label: 'Platform overview', target: '#platform' },
      { label: 'How it works', target: '#walkthrough' },
      { label: 'Architecture', target: '#architecture' },
      { label: 'Cloud & Enterprise', target: '#cloud-enterprise' },
      { label: 'Pricing', target: '/pricing' },
    ],
  },
  {
    title: 'Product & access',
    links: [
      { label: 'Open Source', target: '#open-source' },
      { label: 'Beta Access', target: '/beta' },
      { label: 'Console Access', target: '/dashboard' },
      { label: 'Request a demo', target: '/request-demo' },
      { label: 'Contact', target: '/contact' },
      { label: 'RivicQ Graph (demo)', target: 'fabric/', external: true },
    ],
  },
  {
    title: 'Resources',
    links: [
      { label: 'Documentation', target: 'docs/index.html', external: true },
      { label: 'API reference', target: 'api/index.html', external: true },
      { label: 'System reference', target: 'archify/site/reference.html', external: true },
      { label: 'System maps', target: '/maps' },
      { label: 'Archify gallery', target: 'archify/site/index.html#diagrams', external: true },
      { label: 'Platform animation', target: 'animation.html', external: true },
    ],
  },
  {
    title: 'Company & legal',
    links: [
      { label: 'hello@rivicq.com', target: 'mailto:hello@rivicq.com', external: true },
      { label: 'sales@rivicq.com', target: 'mailto:sales@rivicq.com', external: true },
      { label: 'Security policy', target: 'docs/read.html?doc=SECURITY.md', external: true },
      { label: 'Privacy', target: 'docs/read.html?doc=PRIVACY.md', external: true },
      { label: 'Legal pack', target: 'docs/read.html?doc=LEGAL.md', external: true },
      { label: 'GitHub repository', target: 'https://github.com/RivicQ/RivicQ_CSPM_EaaS', external: true },
    ],
  },
];

const staticHref = (target: string) => {
  if (target.startsWith('http') || target.startsWith('mailto:')) return target;
  return `${process.env.PUBLIC_URL || ''}/${target.replace(/^\//, '')}`;
};

const SiteFooter: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { mode } = useThemeMode();

  const go = (target: string) => {
    if (target.startsWith('#')) {
      if (location.pathname === '/') {
        document.getElementById(target.slice(1))?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } else {
        navigate('/', { state: { scrollTo: target.slice(1) } });
      }
      return;
    }
    navigate(target);
  };

  return (
    <Box component="footer" sx={{ position: 'relative', zIndex: 1, borderTop: '1px solid', borderColor: NEBULA.line, mt: { xs: 6, md: 10 } }}>
      <Container maxWidth="xl" sx={{ py: { xs: 5, md: 7 } }}>
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr 1fr', md: '1.4fr repeat(4, minmax(0, 1fr))' },
            gap: { xs: 3, md: 4 },
          }}
        >
          <Box sx={{ gridColumn: { xs: '1 / -1', md: 'auto' }, pr: { md: 2 } }}>
            <BrandLogo dark={mode === 'dark'} />
            <Typography sx={{ mt: 1.5, color: NEBULA.muted, fontSize: '0.875rem', lineHeight: 1.65, maxWidth: 280 }}>
              Cryptographic Security Posture Management. Shared cryptographic inventory engine, with a commercial
              control plane for enterprise estates.
            </Typography>
            <Stack direction="row" spacing={1} sx={{ mt: 2 }} flexWrap="wrap" useFlexGap>
              <Button
                size="small"
                variant="outlined"
                startIcon={<GitHub />}
                href="https://github.com/RivicQ/RivicQ_CSPM_EaaS"
                target="_blank"
                rel="noopener noreferrer"
                sx={{ borderColor: NEBULA.lineHi, color: NEBULA.text, textTransform: 'none' }}
              >
                GitHub
              </Button>
              <Button
                size="small"
                variant="text"
                startIcon={<MailOutline />}
                href="mailto:hello@rivicq.com"
                sx={{ color: NEBULA.muted, textTransform: 'none' }}
              >
                hello@rivicq.com
              </Button>
            </Stack>
          </Box>

          {COLUMNS.map((column) => (
            <Box key={column.title}>
              <Typography
                component="h2"
                sx={{
                  fontFamily: ARCHIFY_FONTS.mono,
                  fontSize: '0.6875rem',
                  letterSpacing: '0.14em',
                  textTransform: 'uppercase',
                  color: NEBULA.faint,
                  mb: 1.5,
                }}
              >
                {column.title}
              </Typography>
              <Stack spacing={0.75}>
                {column.links.map((link) => {
                  if (link.external) {
                    const isMail = link.target.startsWith('mailto:');
                    return (
                      <Typography
                        key={link.label}
                        component="a"
                        href={staticHref(link.target)}
                        {...(link.target.startsWith('http') ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                        sx={{
                          color: NEBULA.muted,
                          fontSize: '0.8125rem',
                          textDecoration: 'none',
                          '&:hover': { color: NEBULA.text },
                          ...(isMail ? { wordBreak: 'break-word' } : {}),
                        }}
                      >
                        {link.label}
                      </Typography>
                    );
                  }
                  return (
                    <Typography
                      key={link.label}
                      component="button"
                      type="button"
                      onClick={() => go(link.target)}
                      sx={{
                        alignSelf: 'flex-start',
                        border: 0,
                        p: 0,
                        background: 'none',
                        cursor: 'pointer',
                        color: NEBULA.muted,
                        fontSize: '0.8125rem',
                        textAlign: 'left',
                        '&:hover': { color: NEBULA.text },
                        '&:focus-visible': { outline: `2px solid ${NEBULA.accentSoft}`, outlineOffset: 3 },
                      }}
                    >
                      {link.label}
                    </Typography>
                  );
                })}
              </Stack>
            </Box>
          ))}
        </Box>

        <Divider sx={{ my: { xs: 4, md: 5 }, borderColor: NEBULA.line }} />

        <Stack spacing={1.25} alignItems={{ xs: 'flex-start', md: 'center' }}>
          <Typography variant="body2" sx={{ color: NEBULA.muted, textAlign: { xs: 'left', md: 'center' } }}>
            © 2026 RivicQ GmbH · Berlin · Source-available Community edition (Apache-2.0) and commercial Enterprise edition.
          </Typography>
          <Typography variant="caption" sx={{ color: NEBULA.faint, textAlign: { xs: 'left', md: 'center' }, maxWidth: 760, lineHeight: 1.6 }}>
            This website is a static documentation and labeled-demo surface. It runs no scanner and stores no beta or lead
            submission by itself; live scanning and console sessions require a separately deployed RivicQ API. Control
            mappings are not certifications.
          </Typography>
          <TrademarkNotice />
        </Stack>
      </Container>
    </Box>
  );
};

export default SiteFooter;
