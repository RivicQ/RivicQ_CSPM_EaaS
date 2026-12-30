import React from 'react';
import { Box, Button, Chip, Stack, Typography } from '@mui/material';
import { Link } from 'react-router-dom';
import { CheckCircleOutline, WarningAmber } from '@mui/icons-material';
import Section, { SectionIntro } from './Section';
import {
  CLOUD_ARCH_LAYERS,
  ENTERPRISE_BOUNDARIES,
  SIEM_STATUS,
  STATUS_META,
  type CapabilityStatus,
} from '../../data/websiteContent';
import { NEBULA, ARCHIFY_FONTS } from '../../theme/nebulaSurfaces';
import { websiteCtaSx, websiteOutlineCtaSx } from '../../theme/websiteChrome';

const staticHref = (target: string) => `${process.env.PUBLIC_URL || ''}/${target.replace(/^\//, '')}`;

const cardSx = {
  border: '1px solid',
  borderColor: NEBULA.line,
  bgcolor: NEBULA.panel,
  borderRadius: 3,
  p: { xs: 2, md: 2.5 },
  height: '100%',
} as const;

const StatusChip: React.FC<{ status: CapabilityStatus }> = ({ status }) => {
  const meta = STATUS_META[status];
  return <Chip size="small" label={meta.label} color={meta.chipColor} variant="outlined" />;
};

const EnterpriseBoundaryCard: React.FC<{ title: string; body: string; status: CapabilityStatus }> = ({
  title,
  body,
  status,
}) => (
  <Box sx={cardSx}>
    <Stack direction="row" justifyContent="space-between" alignItems="flex-start" spacing={1} sx={{ mb: 1 }}>
      <Typography component="h3" sx={{ fontWeight: 650, fontSize: '0.98rem', color: NEBULA.text }}>
        {title}
      </Typography>
      <StatusChip status={status} />
    </Stack>
    <Typography sx={{ color: NEBULA.muted, fontSize: '0.875rem', lineHeight: 1.65 }}>{body}</Typography>
  </Box>
);

const ENTERPRISE_CARD_STATUS: readonly CapabilityStatus[] = ['limited', 'limited', 'blocked', 'limited'];

const CloudEnterpriseSection: React.FC = () => (
  <Box id="cloud-enterprise" sx={{ scrollMarginTop: 96 }}>
    <Section id="cloud" labelledBy="cloud-title">
      <SectionIntro
        id="cloud-title"
        eyebrow="Cloud architecture"
        title="GitHub Pages is the front door. The engine runs where you deploy it."
        lede="This site is a static documentation and demonstration surface. Scanning, tenant data, authentication and evidence storage live in the separately deployed RivicQ API — never in the browser bundle on GitHub Pages."
        aside={
          <Button
            size="small"
            variant="text"
            href={staticHref('marketing/index.html#cloud')}
            target="_blank"
            rel="noopener noreferrer"
            sx={{ color: NEBULA.muted, textTransform: 'none' }}
          >
            Original cloud page
          </Button>
        }
      />

      <Box
        role="note"
        sx={{
          border: '1px solid',
          borderColor: NEBULA.lineHi,
          bgcolor: NEBULA.raised,
          borderRadius: 2.5,
          p: 2,
          mb: 3,
          display: 'flex',
          gap: 1.25,
          alignItems: 'flex-start',
        }}
      >
        <WarningAmber sx={{ color: NEBULA.accentSoft, fontSize: 20, mt: 0.1 }} />
        <Typography sx={{ color: NEBULA.muted, fontSize: '0.875rem', lineHeight: 1.65 }}>
          GitHub Pages does not run backend scanning services and cannot see a customer cloud. A live scan requires a
          deployed Go API with PostgreSQL and operator-owned secrets. The EaaS sandbox is a separate binary on{' '}
          <Box component="code" sx={{ fontFamily: ARCHIFY_FONTS.mono, color: NEBULA.text }}>:9091</Box> and is not the
          CSPM scanner.
        </Typography>
      </Box>

      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', md: 'repeat(5, minmax(0, 1fr))' },
          gap: 2,
        }}
      >
        {CLOUD_ARCH_LAYERS.map((layer, index) => (
          <Box key={layer.id} sx={{ ...cardSx, display: 'flex', flexDirection: 'column' }}>
            <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1 }}>
              <Box
                component="span"
                aria-hidden="true"
                sx={{
                  width: 24,
                  height: 24,
                  borderRadius: '50%',
                  display: 'grid',
                  placeItems: 'center',
                  flexShrink: 0,
                  fontFamily: ARCHIFY_FONTS.mono,
                  fontSize: '0.6875rem',
                  fontWeight: 600,
                  bgcolor: NEBULA.raised,
                  color: NEBULA.accentSoft,
                  border: '1px solid',
                  borderColor: NEBULA.line,
                }}
              >
                {index + 1}
              </Box>
              <Typography
                sx={{
                  fontFamily: ARCHIFY_FONTS.mono,
                  fontSize: '0.6875rem',
                  letterSpacing: '0.1em',
                  textTransform: 'uppercase',
                  color: NEBULA.faint,
                }}
              >
                {layer.label}
              </Typography>
            </Stack>
            <Typography component="h3" sx={{ fontWeight: 650, fontSize: '0.95rem', color: NEBULA.text, lineHeight: 1.35 }}>
              {layer.title}
            </Typography>
            <Box sx={{ mt: 1, mb: 1.25 }}>
              <StatusChip status={layer.status} />
            </Box>
            <Stack component="ul" spacing={0.75} sx={{ m: 0, pl: 2.1, flex: 1 }}>
              {layer.bullets.map((bullet) => (
                <Typography component="li" key={bullet} sx={{ color: NEBULA.muted, fontSize: '0.8125rem', lineHeight: 1.55 }}>
                  {bullet}
                </Typography>
              ))}
            </Stack>
          </Box>
        ))}
      </Box>

      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.25} sx={{ mt: 3 }} flexWrap="wrap" useFlexGap>
        <Button
          size="small"
          variant="outlined"
          href={staticHref('docs/read.html?doc=ARCHITECTURE.md')}
          target="_blank"
          rel="noopener noreferrer"
          sx={websiteOutlineCtaSx()}
        >
          Architecture document
        </Button>
        <Button
          size="small"
          variant="outlined"
          href={staticHref('docs/read.html?doc=RENDER.md')}
          target="_blank"
          rel="noopener noreferrer"
          sx={websiteOutlineCtaSx()}
        >
          Deploy the API (Render guide)
        </Button>
        <Button
          size="small"
          variant="outlined"
          href={staticHref('docs/read.html?doc=EAAS_DEPLOYMENT.md')}
          target="_blank"
          rel="noopener noreferrer"
          sx={websiteOutlineCtaSx()}
        >
          EaaS sandbox deployment
        </Button>
      </Stack>
    </Section>

    <Section id="enterprise" labelledBy="enterprise-title">
      <SectionIntro
        id="enterprise-title"
        eyebrow="Enterprise architecture"
        title="How RivicQ CSPM fits into an existing security estate."
        lede="Enterprise capabilities are licence-gated control-plane layers on top of the same scan engine. Everything below states its current boundary: tested locally against mocks, dependent on configured credentials, or planned."
        aside={
          <>
            <Button component={Link} to="/enterprise" size="small" variant="outlined" sx={websiteOutlineCtaSx()}>
              Enterprise overview
            </Button>
            <Button component={Link} to="/request-demo" size="small" variant="contained" sx={websiteCtaSx}>
              Talk to sales
            </Button>
          </>
        }
      />

      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))', lg: 'repeat(4, minmax(0, 1fr))' },
          gap: 2,
        }}
      >
        {ENTERPRISE_BOUNDARIES.map((boundary, index) => (
          <EnterpriseBoundaryCard
            key={boundary.title}
            title={boundary.title}
            body={boundary.body}
            status={ENTERPRISE_CARD_STATUS[index] || 'limited'}
          />
        ))}
      </Box>

      <Box
        sx={{
          mt: 3,
          border: '1px solid',
          borderColor: NEBULA.line,
          bgcolor: NEBULA.panel,
          borderRadius: 3,
          overflow: 'hidden',
        }}
      >
        <Box sx={{ p: { xs: 2, md: 2.5 }, borderBottom: '1px solid', borderColor: NEBULA.line }}>
          <Typography sx={{ fontFamily: ARCHIFY_FONTS.mono, fontSize: '0.6875rem', letterSpacing: '0.12em', textTransform: 'uppercase', color: NEBULA.faint }}>
            SIEM and monitoring · integration status
          </Typography>
          <Typography component="h3" sx={{ fontWeight: 650, fontSize: '1.05rem', color: NEBULA.text, mt: 0.75 }}>
            What is implemented, read-only or planned for security operations
          </Typography>
        </Box>
        <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0 }}>
          {SIEM_STATUS.map((row) => (
            <Box
              component="li"
              key={row.target}
              sx={{
                display: 'grid',
                gridTemplateColumns: { xs: '1fr', md: 'minmax(0, 1.1fr) minmax(0, 0.8fr) minmax(0, 2fr)' },
                gap: { xs: 1, md: 2 },
                alignItems: 'start',
                px: { xs: 2, md: 2.5 },
                py: 2,
                borderTop: '1px solid',
                borderColor: NEBULA.line,
                '&:first-of-type': { borderTop: 0 },
              }}
            >
              <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
                <Box
                  component="span"
                  aria-hidden="true"
                  sx={{ display: 'inline-flex', color: row.status === 'planned' ? NEBULA.faint : NEBULA.accentSoft }}
                >
                  {row.status === 'planned' ? <WarningAmber sx={{ fontSize: 16 }} /> : <CheckCircleOutline sx={{ fontSize: 16 }} />}
                </Box>
                <Typography component="span" sx={{ fontWeight: 650, color: NEBULA.text, fontSize: '0.9rem' }}>
                  {row.target}
                </Typography>
                <StatusChip status={row.status} />
              </Stack>
              <Typography sx={{ color: NEBULA.muted, fontSize: '0.8125rem', fontFamily: ARCHIFY_FONTS.mono }}>
                {row.direction}
              </Typography>
              <Typography sx={{ color: NEBULA.muted, fontSize: '0.85rem', lineHeight: 1.6 }}>{row.detail}</Typography>
            </Box>
          ))}
        </Box>
      </Box>
      <Typography sx={{ mt: 1.5, color: NEBULA.faint, fontSize: '0.75rem', lineHeight: 1.55 }}>
        Tested against controlled sample events and local Postgres where noted. No production SIEM was contacted from
        this static site.
      </Typography>
    </Section>
  </Box>
);

export default CloudEnterpriseSection;
