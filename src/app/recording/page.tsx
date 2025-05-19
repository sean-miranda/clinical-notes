'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useVoiceRecorderContext } from '@/contexts/VoiceRecorderContext';
import { useNotesContext } from '@/contexts/NotesContext';
import { Box, Typography, IconButton, CircularProgress } from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import StopIcon from '@mui/icons-material/Stop';
import Navigation from '@/components/Navigation';

function formatTime(seconds: number): string {
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  return `${hrs.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

export default function Recording() {
  const router = useRouter();
  const { 
    startRecording, 
    stopRecording, 
    isRecording, 
    transcript,
    interimTranscript,
    error,
    setTranscript,
    setError
  } = useVoiceRecorderContext();
  const { addNote } = useNotesContext();
  const [isStopping, setIsStopping] = useState(false);
  const [isStarting, setIsStarting] = useState(true);
  const [mounted, setMounted] = useState(false);
  const [startTime, setStartTime] = useState<number | null>(null);
  const [duration, setDuration] = useState(0);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Start recording when component mounts
  useEffect(() => {
    let isMounted = true;

    const start = async () => {
      try {
        if (!isMounted) return;
        setIsStarting(true);
        await startRecording();
        if (isMounted) {
          setIsStarting(false);
          setStartTime(Date.now());
        }
      } catch (err) {
        console.error('Error starting recording:', err);
        if (isMounted) {
          setError('Failed to start recording');
          router.push('/');
        }
      }
    };
    start();

    // Cleanup when component unmounts
    return () => {
      isMounted = false;
      if (isRecording) {
        stopRecording();
      }
    };
  }, [startRecording, stopRecording, isRecording, setError, router]);

  // Update duration while recording
  useEffect(() => {
    if (!isRecording || !startTime) return;

    const interval = setInterval(() => {
      setDuration(Math.floor((Date.now() - startTime) / 1000));
    }, 1000);

    return () => clearInterval(interval);
  }, [isRecording, startTime]);

  // Only redirect to notes page when explicitly stopping
  useEffect(() => {
    if (!mounted) return;
    
    if (!isRecording && isStopping && !isStarting) {
      router.push('/notes');
    }
  }, [isRecording, isStopping, isStarting, router, mounted]);

  const handleBack = async () => {
    try {
      if (isRecording || isStarting) {
        await stopRecording();
      }
      router.push('/');
    } catch (error) {
      console.error('Error stopping recording:', error);
      router.push('/');
    }
  };

  const handleStopRecording = async () => {
    try {
      setIsStopping(true);
      await stopRecording();
      
      // Create a new note
      addNote({
        patientName: 'New Patient', // Default name, in a real app this would come from a form
        date: new Date(),
        duration: formatTime(duration),
        condition: transcript.split('.')[0], // Use the first sentence of the transcript as the condition
        summary: transcript,
        patientHistory: [],
      });
    } catch (err) {
      console.error('Error stopping recording:', err);
      setError('Failed to stop recording');
    }
  };

  if (!mounted) {
    return null;
  }

  if (isStarting) {
    return (
      <main>
        <Box sx={{ bgcolor: 'primary.main', color: 'white', py: 2, px: 3 }}>
          <IconButton color="inherit" sx={{ ml: -1 }} onClick={handleBack}>
            <ArrowBackIcon />
          </IconButton>
        </Box>
        <Box
          sx={{
            height: 'calc(100vh - 144px)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            px: 3,
          }}
        >
          <CircularProgress />
          <Typography variant="body1" sx={{ mt: 2 }}>
            Starting recording...
          </Typography>
        </Box>
        <Navigation />
      </main>
    );
  }

  if (error) {
    return (
      <main>
        <Box sx={{ bgcolor: 'primary.main', color: 'white', py: 2, px: 3 }}>
          <IconButton color="inherit" sx={{ ml: -1 }} onClick={handleBack}>
            <ArrowBackIcon />
          </IconButton>
        </Box>
        <Box
          sx={{
            height: 'calc(100vh - 144px)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            px: 3,
          }}
        >
          <Typography variant="h6" color="error" sx={{ mb: 2 }}>
            Error
          </Typography>
          <Typography variant="body1" sx={{ mb: 4, textAlign: 'center' }}>
            {error}
          </Typography>
          <IconButton 
            color="primary" 
            onClick={handleBack}
            sx={{ 
              width: 56, 
              height: 56,
              bgcolor: 'background.paper',
              boxShadow: 1,
              '&:hover': { bgcolor: 'background.paper' }
            }}
          >
            <ArrowBackIcon />
          </IconButton>
        </Box>
        <Navigation />
      </main>
    );
  }

  return (
    <main>
      <Box sx={{ bgcolor: 'primary.main', color: 'white', py: 2, px: 3 }}>
        <IconButton color="inherit" sx={{ ml: -1 }} onClick={handleBack}>
          <ArrowBackIcon />
        </IconButton>
      </Box>

      <Box
        sx={{
          height: 'calc(100vh - 144px)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          px: 3,
        }}
      >
        <Typography variant="h6" sx={{ mb: 4 }}>Listening</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 6, textAlign: 'center' }}>
          Keep this screen open when discussing with your patient.
        </Typography>

        {/* Live Transcription Display */}
        <Box
          sx={{
            width: '100%',
            maxWidth: 600,
            mb: 4,
            p: 2,
            borderRadius: 2,
            bgcolor: 'background.paper',
            boxShadow: 1,
            maxHeight: '30vh',
            overflowY: 'auto',
            minHeight: '100px',
          }}
        >
          <Typography variant="body1" sx={{ whiteSpace: 'pre-wrap', minHeight: '1em' }}>
            {transcript}
            {interimTranscript && (
              <Box component="span" sx={{ color: 'text.secondary', fontStyle: 'italic' }}>
                {' '}{interimTranscript}
              </Box>
            )}
          </Typography>
        </Box>

        <Box sx={{ position: 'relative', width: 200, height: 200, mb: 4 }}>
          {/* Animated circles */}
          {[...Array(3)].map((_, i) => (
            <Box
              key={i}
              sx={{
                position: 'absolute',
                top: '50%',
                left: '50%',
                transform: 'translate(-50%, -50%)',
                width: '100%',
                height: '100%',
                borderRadius: '50%',
                border: '2px solid',
                borderColor: 'primary.main',
                animation: !isRecording ? 'ripple 2s infinite' : 'none',
                animationDelay: `${i * 0.5}s`,
                opacity: isRecording ? 0.3 : 0,
                '@keyframes ripple': {
                  '0%': {
                    transform: 'translate(-50%, -50%) scale(0.5)',
                    opacity: 0.3,
                  },
                  '100%': {
                    transform: 'translate(-50%, -50%) scale(1.2)',
                    opacity: 0,
                  },
                },
              }}
            />
          ))}

          {/* Microphone icon in center */}
          <Box
            sx={{
              position: 'absolute',
              top: '50%',
              left: '50%',
              transform: 'translate(-50%, -50%)',
              width: 64,
              height: 64,
              borderRadius: '50%',
              bgcolor: 'primary.main',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Box component="img" src="/microphone-icon.svg" sx={{ width: 32, height: 32, filter: 'brightness(0) invert(1)' }} />
          </Box>
        </Box>

        {/* Control buttons */}
        <Box sx={{ display: 'flex', gap: 3, alignItems: 'center' }}>
          <Box
            onClick={handleStopRecording}
            sx={{
              width: 56,
              height: 56,
              borderRadius: '50%',
              bgcolor: 'error.main',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              '&:hover': { bgcolor: 'error.dark' },
            }}
          >
            <StopIcon sx={{ color: 'white', fontSize: 28 }} />
          </Box>
        </Box>
      </Box>
      <Navigation />
    </main>
  );
} 