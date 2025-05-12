'use client';

import React from 'react';
import { Box, Typography, Button } from '@mui/material';
import { AlertCircle } from 'lucide-react';

interface Props {
  children: React.ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class GlobalErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    // Only log if it's not a message channel error
    if (!error.message?.includes('message channel closed')) {
      console.error('Error caught by global boundary:', error, errorInfo);
    }
  }

  render() {
    if (this.state.hasError) {
      // Don't show UI for message channel errors
      if (this.state.error?.message?.includes('message channel closed')) {
        return this.props.children;
      }

      return (
        <Box
          sx={{
            minHeight: '100vh',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            p: 3,
            bgcolor: 'background.default',
          }}
        >
          <Box
            sx={{
              display: 'flex',
              alignItems: 'center',
              gap: 2,
              mb: 3,
              color: 'error.main',
            }}
          >
            <AlertCircle size={24} />
            <Typography variant="h5">Something went wrong</Typography>
          </Box>
          <Typography
            variant="body1"
            sx={{
              mb: 4,
              maxWidth: 600,
              textAlign: 'center',
              color: 'text.secondary',
            }}
          >
            {this.state.error?.message || 'An unexpected error occurred'}
          </Typography>
          <Button
            variant="contained"
            onClick={() => window.location.reload()}
            sx={{ borderRadius: 2 }}
          >
            Reload Page
          </Button>
        </Box>
      );
    }

    return this.props.children;
  }
} 