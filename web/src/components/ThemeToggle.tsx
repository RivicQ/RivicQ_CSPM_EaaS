import React from 'react';
import { IconButton, Tooltip } from '@mui/material';
import { Brightness4, Brightness7 } from '@mui/icons-material';
import { useThemeMode } from '../theme/ThemeContext';

const ThemeToggle: React.FC = () => {
  const { mode, toggleMode } = useThemeMode();
  const nextMode = mode === 'dark' ? 'light' : 'dark';

  return (
    <Tooltip title={`Switch to ${nextMode} theme`}>
      <IconButton
        aria-label={`Switch to ${nextMode} theme`}
        onClick={toggleMode}
        sx={{
          width: 32,
          height: 32,
          borderRadius: '6px',
          border: '1px solid var(--rvq-border)',
          bgcolor: 'var(--rvq-surface)',
          color: 'var(--rvq-text-secondary)',
          '&:hover': {
            bgcolor: 'var(--rvq-surface-raised)',
            borderColor: 'var(--rvq-border-strong)',
          },
        }}
      >
        {mode === 'dark' ? <Brightness7 sx={{ fontSize: 18 }} /> : <Brightness4 sx={{ fontSize: 18 }} />}
      </IconButton>
    </Tooltip>
  );
};

export default ThemeToggle;
