import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Box, Button, Chip, Stack, Typography } from '@mui/material';
import {
  ArrowForward,
  GitHub,
  NorthEast,
  ShieldOutlined,
} from '@mui/icons-material';
import PublicShell from '../components/brand/PublicShell';
import NebulaBackdrop from '../components/brand/NebulaBackdrop';
import { Section, SectionIntro } from '../components/home/Section';
import ProductWalkthrough from '../components/home/ProductWalkthrough';
import FeaturedDiagrams from '../components/home/FeaturedDiagrams';
import ShowcaseSection from '../components/home/ShowcaseSection';
import CloudEnterpriseSection from '../components/home/CloudEnterpriseSection';
import OpenSourceSection from '../components/home/OpenSourceSection';
import AccessSection from '../components/home/AccessSection';
import {
  MODULE_GROUPS,
  PROBLEM_CARDS,
  PUBLIC_STATUS_LINE,
  SELECTED_HOME_DIAGRAMS,
  STATUS_META,
  WALKTHROUGH_STAGES,
  WHAT_RIVICQ_DOES,
} from '../data/websiteContent';
import { ARCHIFY_DIAGRAMS_HUB } from '../data/archifyDiagrams';
import { PUBLIC_STATUS_NEXT_MOVE } from '../data/publicInfrastructure';
import {
  ARCHIFY_FONTS,
  NEBULA,
  archifyAuraLayersSx,
  archifyTitleSx,
} from '../theme/nebulaSurfaces';
import { PRISM } from '../theme/prism';
import { websiteCtaSx, websiteOutlineCtaSx } from '../theme/websiteChrome';

const staticHref = (target: string) => `${process.env.PUBLIC_URL || ''}/${target.replace(/^\//, '')}`;

const panelSx = {
  bgcolor: NEBULA.panel,
  border: '1px solid',
  borderColor: NEBULA.line,
  borderRadius: 3,
} as const;

const monoLabelSx = {
  fontFamily: ARCHIFY_FONTS.mono,
  fontSize: '0.6875rem',
  fontWeight: 600,
  letterSpacing: '0.12em',
  textTransform: 'uppercase',
  color: NEBULA.faint,
} as const;

const DEEP_DIVES = [
  { label: 'CSPM overview', to: '/product/cspm', desc: 'What cryptographic security posture means here.' },
  { label: 'CBOM', to: '/cbom', desc: 'How CycloneDX evidence is produced and exported.' },
  { label: 'Post-quantum', to: '/pqc', desc: 'PQC readiness, migration classes and local scoring.' },
  { label: 'Enterprise', to: '/enterprise', desc: 'Licence boundary and control-plane capabilities.' },
  { label: 'Security', to: '/security', desc: 'Security model, tenancy and disclosure.' },
  { label: 'System maps', to: '/maps', desc: 'All 12 interactive diagrams in one gallery.' },
];

const scrollToId = (id: string) => {
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
};

const Home: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();

  React.useEffect(() => {
    const state = location.state as { scrollTo?: string } | null;
    if (!state?.scrollTo) return undefined;
    const timer = window.setTimeout(() => scrollToId(state.scrollTo as string), 60);
    return () => window.clearTimeout(timer);
  }, [location.state, location.key]);

  React.useEffect(() => {
    if (!window.location.hash) return undefined;
    const id = window.location.hash.slice(1);
    const timer = window.setTimeout(() => scrollToId(id), 80);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <PublicShell>
      {/* 1 — HERO AND PRODUCT INTRODUCTION */}
      <Box
        component="section"
        id="home"
        aria-labelledby="hero-title"
        sx={{
          position: 'relative',
          overflow: 'hidden',
          borderBottom: '1px solid',
          borderColor: NEBULA.line,
          scrollMarginTop: 96,
        }}
      >
        <Box sx={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
          <NebulaBackdrop />
        </Box>
        <Box
          aria-hidden
          sx={{
            ...archifyAuraLayersSx.radial,
            background: `
              radial-gradient(ellipse 50% 45% at 50% 0%, rgba(56,189,248,0.06), transparent 70%),
              radial-gradient(ellipse 55% 48% at 50% 18%, ${PRISM.brand.violet500}33, transparent 68%)
            `,
          }}
        />
        <Box
          sx={{
            position: 'relative',
            zIndex: 1,
            maxWidth: 1120,
            mx: 'auto',
            px: { xs: 2, md: 3 },
            pt: { xs: 7, md: 11 },
            pb: { xs: 6, md: 9 },
            textAlign: 'center',
          }}
        >
          <Typography
            sx={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 1,
              px: 1.1,
              py: 0.4,
              pl: 0.45,
              mb: 2.5,
              border: '1px solid',
              borderColor: NEBULA.lineHi,
              borderRadius: 999,
              bgcolor: NEBULA.raised,
              color: NEBULA.muted,
              fontSize: '0.8125rem',
            }}
          >
            <Box
              component="span"
              sx={{
                px: 0.9,
                py: 0.35,
                borderRadius: 999,
                bgcolor: NEBULA.accent,
                color: PRISM.dark.text,
                fontFamily: ARCHIFY_FONTS.mono,
                fontSize: '0.6875rem',
                fontWeight: 600,
              }}
            >
              CSPM
            </Box>
            RivicQ · Cryptographic Security Posture Management
          </Typography>

          <Typography
            id="hero-title"
            component="h1"
            sx={{
              ...archifyTitleSx,
              fontSize: { xs: '2.35rem', md: '3.6rem' },
              mb: 2.25,
              mx: 'auto',
              maxWidth: 980,
              textWrap: 'balance',
            }}
          >
            Know what cryptography protects your business{' '}
            <Box
              component="em"
              sx={{
                fontFamily: PRISM.typography.display,
                fontStyle: 'normal',
                fontWeight: 500,
                background: `linear-gradient(100deg, ${PRISM.brand.violet400} 0%, ${PRISM.brand.violet500} 45%, ${PRISM.brand.violet600} 100%)`,
                WebkitBackgroundClip: 'text',
                backgroundClip: 'text',
                color: 'transparent',
              }}
            >
              before attackers do.
            </Box>
          </Typography>

          <Typography
            sx={{
              color: NEBULA.muted,
              maxWidth: 800,
              mx: 'auto',
              mb: 3.25,
              fontSize: { xs: '1rem', md: '1.15rem' },
              lineHeight: 1.65,
            }}
          >
            RivicQ CSPM discovers, inventories and assesses the cryptography across your source, endpoints and
            workloads — then returns CycloneDX CBOM evidence, deterministic policy gates and a practical
            post-quantum migration plan. Built for security, platform and cryptography teams moving to
            quantum-safe infrastructure.
          </Typography>

          <Stack
            direction={{ xs: 'column', sm: 'row' }}
            spacing={1.5}
            justifyContent="center"
            alignItems="center"
            sx={{ mb: 3.5 }}
            flexWrap="wrap"
            useFlexGap
          >
            <Button
              variant="contained"
              size="large"
              endIcon={<ArrowForward />}
              onClick={() => scrollToId('platform')}
              sx={{ ...websiteCtaSx, px: 3, py: 1.2, borderRadius: '999px' }}
            >
              Explore the Platform
            </Button>
            <Button
              variant="outlined"
              size="large"
              startIcon={<GitHub />}
              onClick={() => scrollToId('open-source')}
              sx={{ ...websiteOutlineCtaSx(), px: 3, py: 1.2, borderRadius: '999px', bgcolor: NEBULA.panel }}
            >
              Explore Open Source
            </Button>
            <Button
              variant="text"
              size="large"
              endIcon={<NorthEast />}
              onClick={() => navigate('/beta')}
              sx={{ px: 2.5, py: 1.2, color: NEBULA.muted, textTransform: 'none', '&:hover': { color: NEBULA.text } }}
            >
              Request Beta Access
            </Button>
          </Stack>

          <Box
            component="nav"
            aria-label="Product workflow stages"
            sx={{
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'center',
              gap: 1,
              maxWidth: 860,
              mx: 'auto',
            }}
          >
            {WALKTHROUGH_STAGES.map((stage, index) => (
              <React.Fragment key={stage.id}>
                <Button
                  size="small"
                  onClick={() => scrollToId('walkthrough')}
                  aria-label={`Jump to walkthrough stage ${index + 1}: ${stage.label}`}
                  sx={{
                    minHeight: 36,
                    px: 1.5,
                    borderRadius: '999px',
                    border: '1px solid',
                    borderColor: NEBULA.line,
                    bgcolor: NEBULA.panel,
                    color: NEBULA.text,
                    fontFamily: ARCHIFY_FONTS.mono,
                    fontSize: '0.75rem',
                    textTransform: 'none',
                    '&:hover': { borderColor: NEBULA.accentSoft, bgcolor: NEBULA.raised },
                  }}
                >
                  <Box component="span" sx={{ color: NEBULA.accentSoft, mr: 0.75 }}>
                    {String(index + 1).padStart(2, '0')}
                  </Box>
                  {stage.label}
                </Button>
                {index < WALKTHROUGH_STAGES.length - 1 && (
                  <Box
                    component="span"
                    aria-hidden="true"
                    sx={{ alignSelf: 'center', color: NEBULA.faint, fontFamily: ARCHIFY_FONTS.mono, fontSize: '0.75rem' }}
                  >
                    →
                  </Box>
                )}
              </React.Fragment>
            ))}
          </Box>

          <Stack
            direction="row"
            spacing={1}
            justifyContent="center"
            flexWrap="wrap"
            useFlexGap
            sx={{ mt: 2.5 }}
          >
            <Chip size="small" label="CycloneDX CBOM" variant="outlined" sx={{ color: NEBULA.muted, borderColor: NEBULA.line }} />
            <Chip size="small" label="Policy gate · CI" variant="outlined" sx={{ color: NEBULA.muted, borderColor: NEBULA.line }} />
            <Chip size="small" label="PQC readiness · ML-KEM / ML-DSA" variant="outlined" sx={{ color: NEBULA.muted, borderColor: NEBULA.line }} />
            <Chip size="small" label="Community Apache-2.0 · Enterprise licensed" variant="outlined" sx={{ color: NEBULA.muted, borderColor: NEBULA.line }} />
          </Stack>
        </Box>
      </Box>

      {/* 2 — THE SECURITY PROBLEM */}
      <Section id="problem" labelledBy="problem-title">
        <SectionIntro
          id="problem-title"
          eyebrow="The security problem"
          title="You cannot migrate what you cannot see."
          lede="Cryptography is embedded across applications, endpoints, cloud services and the supply chain. Most organisations have no reliable inventory of which algorithms, keys and certificates protect what — and no repeatable way to prove it."
        />
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))', lg: 'repeat(3, minmax(0, 1fr))' },
            gap: 2,
          }}
        >
          {PROBLEM_CARDS.map((card, index) => (
            <Box key={card.title} sx={{ ...panelSx, p: { xs: 2, md: 2.5 }, height: '100%' }}>
              <Typography sx={{ ...monoLabelSx, color: NEBULA.accentSoft }}>
                {String(index + 1).padStart(2, '0')}
              </Typography>
              <Typography component="h3" sx={{ fontWeight: 650, fontSize: '1.05rem', color: NEBULA.text, mt: 1, mb: 1 }}>
                {card.title}
              </Typography>
              <Typography sx={{ color: NEBULA.muted, fontSize: '0.875rem', lineHeight: 1.65 }}>{card.body}</Typography>
            </Box>
          ))}
        </Box>
      </Section>

      {/* 3 — WHAT RIVICQ CSPM DOES */}
      <Section id="platform" labelledBy="platform-title">
        <SectionIntro
          id="platform-title"
          eyebrow="What RivicQ CSPM does"
          title="One engine: discover, identify, assess, and return evidence."
          lede="RivicQ turns scattered cryptographic facts into a classified inventory, a deterministic policy decision and machine-readable evidence your security and engineering teams can act on."
        />
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))', lg: 'repeat(4, minmax(0, 1fr))' },
            gap: 2,
          }}
        >
          {WHAT_RIVICQ_DOES.map((step) => (
            <Box key={step.step} sx={{ ...panelSx, p: { xs: 2, md: 2.5 }, height: '100%', position: 'relative', overflow: 'hidden' }}>
              <Typography
                aria-hidden="true"
                sx={{
                  position: 'absolute',
                  right: 14,
                  top: 6,
                  fontFamily: ARCHIFY_FONTS.title,
                  fontSize: '2.6rem',
                  fontWeight: 600,
                  letterSpacing: '-0.04em',
                  color: NEBULA.raised,
                }}
              >
                {step.step}
              </Typography>
              <Typography sx={{ ...monoLabelSx, color: NEBULA.accentSoft, position: 'relative' }}>
                Step {step.step}
              </Typography>
              <Typography component="h3" sx={{ fontWeight: 650, fontSize: '1.05rem', color: NEBULA.text, mt: 1, mb: 1, position: 'relative' }}>
                {step.title}
              </Typography>
              <Typography sx={{ color: NEBULA.muted, fontSize: '0.875rem', lineHeight: 1.65, position: 'relative' }}>
                {step.body}
              </Typography>
            </Box>
          ))}
        </Box>

        <Box
          role="note"
          aria-label="Current status and next move"
          sx={{
            mt: 3,
            p: { xs: 2, md: 2.5 },
            borderRadius: 3,
            border: '1px solid',
            borderColor: NEBULA.lineHi,
            bgcolor: NEBULA.raised,
          }}
        >
          <Stack direction="row" spacing={1.25} alignItems="flex-start">
            <ShieldOutlined sx={{ color: NEBULA.accentSoft, fontSize: 20, mt: 0.15 }} />
            <Box>
              <Typography sx={{ ...monoLabelSx, mb: 0.5 }}>Current status / next move</Typography>
              <Typography sx={{ color: NEBULA.muted, fontSize: '0.875rem', lineHeight: 1.65 }}>
                {PUBLIC_STATUS_NEXT_MOVE}
              </Typography>
              <Typography sx={{ color: NEBULA.faint, fontSize: '0.75rem', lineHeight: 1.55, mt: 0.75 }}>
                {PUBLIC_STATUS_LINE}
              </Typography>
            </Box>
          </Stack>
        </Box>
      </Section>

      {/* 4 — COMPLETE PRODUCT WALKTHROUGH */}
      <Section id="walkthrough" labelledBy="walkthrough-title">
        <SectionIntro
          id="walkthrough-title"
          eyebrow="Product walkthrough"
          title="How RivicQ CSPM works — six stages from target to audit evidence."
          lede="An interactive version of the platform workflow animation. Every stage shows what enters the system, what the platform processes, which component performs it, what is produced and how the next stage uses it — with the current boundary stated plainly."
          aside={
            <>
              <Button
                size="small"
                variant="outlined"
                href={staticHref('animation.html')}
                target="_blank"
                rel="noopener noreferrer"
                sx={websiteOutlineCtaSx()}
              >
                Open full animation
              </Button>
              <Button component="a" href="#architecture" onClick={(e) => { e.preventDefault(); scrollToId('architecture'); }} size="small" variant="text" sx={{ color: NEBULA.muted, textTransform: 'none' }}>
                See architecture maps
              </Button>
            </>
          }
        />
        <ProductWalkthrough />
        <Typography sx={{ mt: 2, color: NEBULA.faint, fontSize: '0.75rem', lineHeight: 1.55 }}>
          Animations and stages explain actual product behaviour. They do not simulate unimplemented functionality as if
          it were live. The original workflow animation remains available at{' '}
          <Box component="a" href={staticHref('animation.html')} target="_blank" rel="noopener noreferrer" sx={{ color: NEBULA.accentSoft }}>
            animation.html
          </Box>
          .
        </Typography>
      </Section>

      {/* 5 — PLATFORM MODULES */}
      <Section id="modules" labelledBy="modules-title">
        <SectionIntro
          id="modules-title"
          eyebrow="Platform modules"
          title="Grouped by the job they do — with honest status."
          lede="Every module states whether it is implemented and tested, limited by configuration, experimental, planned or blocked by external setup. A module described as planned is not presented as operational."
          aside={
            <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap>
              {(['ready', 'limited', 'planned', 'blocked'] as const).map((status) => (
                <Chip
                  key={status}
                  size="small"
                  label={STATUS_META[status].label}
                  color={STATUS_META[status].chipColor}
                  variant="outlined"
                />
              ))}
            </Stack>
          }
        />
        <Stack spacing={3}>
          {MODULE_GROUPS.map((group, groupIndex) => (
            <Box key={group.title}>
              <Stack direction="row" spacing={1.25} alignItems="baseline" flexWrap="wrap" useFlexGap sx={{ mb: 1.5 }}>
                <Typography component="h3" sx={{ fontFamily: ARCHIFY_FONTS.title, fontWeight: 500, fontSize: { xs: '1.2rem', md: '1.4rem' }, color: NEBULA.text, letterSpacing: '-0.02em' }}>
                  {group.title}
                </Typography>
                <Typography sx={{ color: NEBULA.muted, fontSize: '0.875rem', lineHeight: 1.55 }}>
                  {group.blurb}
                </Typography>
              </Stack>
              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))', lg: 'repeat(4, minmax(0, 1fr))' },
                  gap: 2,
                }}
              >
                {group.modules.map((module) => {
                  const meta = STATUS_META[module.status];
                  return (
                    <Box key={module.name} sx={{ ...panelSx, p: 2.25, height: '100%', display: 'flex', flexDirection: 'column' }}>
                      <Stack direction="row" justifyContent="space-between" alignItems="flex-start" spacing={1} sx={{ mb: 1 }}>
                        <Typography component="h4" sx={{ fontWeight: 650, fontSize: '0.95rem', color: NEBULA.text, lineHeight: 1.35 }}>
                          {module.name}
                        </Typography>
                        <Chip size="small" label={meta.label} color={meta.chipColor} variant="outlined" sx={{ flexShrink: 0 }} />
                      </Stack>
                      <Typography sx={{ color: NEBULA.muted, fontSize: '0.8125rem', lineHeight: 1.6, flex: 1 }}>
                        {module.description}
                      </Typography>
                      <Typography sx={{ color: NEBULA.faint, fontSize: '0.75rem', lineHeight: 1.55, mt: 1.5, pt: 1.25, borderTop: '1px solid', borderColor: NEBULA.line }}>
                        <Box component="span" sx={{ color: NEBULA.muted, fontWeight: 600 }}>Boundary: </Box>
                        {module.boundary}
                      </Typography>
                    </Box>
                  );
                })}
              </Box>
              {groupIndex < MODULE_GROUPS.length - 1 && (
                <Box sx={{ mt: 3, borderTop: '1px solid', borderColor: NEBULA.line }} />
              )}
            </Box>
          ))}
        </Stack>
      </Section>

      {/* 6 — LIVE OR INTERACTIVE PRODUCT SHOWCASE */}
      <ShowcaseSection />

      {/* 7 — CLOUD ARCHITECTURE + 8 — ENTERPRISE ARCHITECTURE */}
      <CloudEnterpriseSection />

      {/* 9 — ARCHITECTURE AND TECHNICAL DIAGRAMS */}
      <Section id="architecture" labelledBy="architecture-title">
        <SectionIntro
          id="architecture-title"
          eyebrow="Architecture and technical diagrams"
          title="Twelve interactive maps of the system."
          lede="The Archify documentation set covers the whole system. Four of the most useful maps are embedded below — each opens in a full-screen present mode — and the complete catalogue remains available in the Archify gallery."
          aside={
            <>
              <Button
                size="small"
                variant="contained"
                href={ARCHIFY_DIAGRAMS_HUB}
                target="_blank"
                rel="noopener noreferrer"
                sx={websiteCtaSx}
              >
                Explore full architecture documentation
              </Button>
            </>
          }
        />
        <FeaturedDiagrams diagramIds={SELECTED_HOME_DIAGRAMS} />

        <Box
          sx={{
            mt: 3,
            ...panelSx,
            p: { xs: 2, md: 2.5 },
          }}
        >
          <Typography sx={monoLabelSx}>Product deep dives</Typography>
          <Box
            sx={{
              mt: 1.5,
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))', lg: 'repeat(3, minmax(0, 1fr))' },
              gap: 1.5,
            }}
          >
            {DEEP_DIVES.map((item) => (
              <Box
                key={item.to}
                component="button"
                type="button"
                onClick={() => navigate(item.to)}
                sx={{
                  textAlign: 'left',
                  cursor: 'pointer',
                  px: 1.75,
                  py: 1.5,
                  borderRadius: 2,
                  border: '1px solid',
                  borderColor: NEBULA.line,
                  bgcolor: NEBULA.ink,
                  color: NEBULA.text,
                  transition: `border-color ${PRISM.motion.base}, background-color ${PRISM.motion.base}`,
                  '&:hover': { borderColor: NEBULA.accentSoft, bgcolor: NEBULA.raised },
                  '&:focus-visible': { outline: `2px solid ${NEBULA.accentSoft}`, outlineOffset: 2 },
                }}
              >
                <Typography sx={{ fontWeight: 650, fontSize: '0.9rem' }}>{item.label} →</Typography>
                <Typography sx={{ color: NEBULA.muted, fontSize: '0.8125rem', lineHeight: 1.55, mt: 0.5 }}>{item.desc}</Typography>
              </Box>
            ))}
          </Box>
        </Box>
      </Section>

      {/* 10 — OPEN-SOURCE PLATFORM + 11 — OPEN SOURCE TO ENTERPRISE */}
      <OpenSourceSection />

      {/* 12 — PRICING + 13 — BETA ACCESS + 14 — CONSOLE ACCESS + 15 — FINAL CTA */}
      <AccessSection />
    </PublicShell>
  );
};

export default Home;
