'use client';

import { useState, useCallback, useRef, useEffect } from 'react';

interface UseVoiceRecorderReturn {
  isRecording: boolean;
  isPaused: boolean;
  recordingTime: number;
  transcription: string;
  startRecording: () => Promise<void>;
  stopRecording: () => Promise<{ audio: Blob; transcription: string }>;
  pauseRecording: () => void;
  resumeRecording: () => void;
  error: string | null;
}

export function useVoiceRecorder(): UseVoiceRecorderReturn {
  const [mediaRecorder, setMediaRecorder] = useState<MediaRecorder | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [timer, setTimer] = useState<NodeJS.Timeout | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const [transcription, setTranscription] = useState('');
  const recognitionRef = useRef<SpeechRecognition | null>(null);
  const cleanupTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const isNavigatingRef = useRef(false);
  const isInitialMountRef = useRef(true);

  const checkBrowserSupport = useCallback(() => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error('Audio recording is not supported in this browser');
    }
    if (!('webkitSpeechRecognition' in window) && !('SpeechRecognition' in window)) {
      throw new Error('Speech recognition is not supported in this browser');
    }
  }, []);

  const cleanupSpeechRecognition = useCallback(() => {
    if (cleanupTimeoutRef.current) {
      clearTimeout(cleanupTimeoutRef.current);
      cleanupTimeoutRef.current = null;
    }

    if (recognitionRef.current && !isNavigatingRef.current) {
      try {
        const currentRecognition = recognitionRef.current;
        currentRecognition.onend = null;
        currentRecognition.onerror = null;
        currentRecognition.onresult = null;
        currentRecognition.onstart = null;
        currentRecognition.abort();
        console.log('Speech recognition cleaned up');
      } catch (err) {
        console.error('Error cleaning up speech recognition:', err);
      }
      recognitionRef.current = null;
    }
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    // Skip cleanup on initial mount
    if (isInitialMountRef.current) {
      isInitialMountRef.current = false;
      return;
    }

    return () => {
      console.log('Cleaning up voice recorder...');
      isNavigatingRef.current = true;
      
      // Stop speech recognition
      if (recognitionRef.current) {
        try {
          const currentRecognition = recognitionRef.current;
          // Remove all event listeners first
          currentRecognition.onend = null;
          currentRecognition.onerror = null;
          currentRecognition.onresult = null;
          currentRecognition.onstart = null;
          // Then stop it
          currentRecognition.stop();
          // Finally abort it
          currentRecognition.abort();
          console.log('Speech recognition stopped and aborted during cleanup');
        } catch (err) {
          console.error('Error stopping speech recognition during cleanup:', err);
        }
        recognitionRef.current = null;
      }

      // Stop media recorder
      if (mediaRecorder && mediaRecorder.state !== 'inactive') {
        try {
          mediaRecorder.stop();
        } catch (err) {
          console.error('Error stopping media recorder:', err);
        }
      }

      // Clear timers
      if (timer) {
        clearInterval(timer);
        setTimer(null);
      }
      if (cleanupTimeoutRef.current) {
        clearTimeout(cleanupTimeoutRef.current);
        cleanupTimeoutRef.current = null;
      }
    };
  }, [mediaRecorder, timer]);

  const startRecording = async () => {
    if (isRecording) return;

    try {
      checkBrowserSupport();

      // Clean up any existing speech recognition
      if (recognitionRef.current) {
        try {
          const currentRecognition = recognitionRef.current;
          currentRecognition.onend = null;
          currentRecognition.onerror = null;
          currentRecognition.onresult = null;
          currentRecognition.onstart = null;
          currentRecognition.stop();
          currentRecognition.abort();
          console.log('Cleaned up existing speech recognition');
        } catch (err) {
          console.error('Error cleaning up existing speech recognition:', err);
        }
        recognitionRef.current = null;
      }

      // First check if we have any audio input devices
      const devices = await navigator.mediaDevices.enumerateDevices();
      const audioInputs = devices.filter(device => device.kind === 'audioinput');
      
      if (audioInputs.length === 0) {
        throw new Error('No microphone found. Please connect a microphone and try again.');
      }

      console.log('Requesting microphone access...');
      const stream = await navigator.mediaDevices.getUserMedia({ 
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true
        }
      });
      
      // Reset all states before starting new recording
      setIsRecording(true);
      setError(null);
      setRecordingTime(0);
      setTranscription('');
      audioChunksRef.current = [];
      
      // Clear any existing timer
      if (timer) {
        clearInterval(timer);
        setTimer(null);
      }

      // Start the timer
      const intervalId = setInterval(() => {
        setRecordingTime((prev) => prev + 1);
      }, 1000);
      setTimer(intervalId);

      // Initialize speech recognition with retry logic
      console.log('Initializing speech recognition...');
      const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      let recognition: SpeechRecognition | null = null;
      let retryCount = 0;
      const maxRetries = 3;

      const initializeRecognition = () => {
        try {
          const newRecognition = new SpeechRecognition();
          newRecognition.continuous = true;
          newRecognition.interimResults = true;
          newRecognition.lang = 'en-US';
          newRecognition.maxAlternatives = 1;

          newRecognition.onstart = () => {
            console.log('Speech recognition started successfully');
            retryCount = 0; // Reset retry count on successful start
          };

          newRecognition.onend = () => {
            console.log('Speech recognition ended');
            if (isRecording && !isPaused && newRecognition && !isNavigatingRef.current) {
              console.log('Attempting to restart speech recognition...');
              if (retryCount < maxRetries) {
                retryCount++;
                const delay = Math.min(1000 * Math.pow(2, retryCount), 5000);
                cleanupTimeoutRef.current = setTimeout(() => {
                  try {
                    newRecognition.start();
                    console.log(`Speech recognition restart attempt ${retryCount} (delayed ${delay}ms)`);
                  } catch (err) {
                    console.error('Failed to restart speech recognition:', err);
                    if (retryCount < maxRetries) {
                      cleanupTimeoutRef.current = setTimeout(() => {
                        initializeRecognition(); // Try reinitializing with delay
                      }, delay);
                    }
                  }
                }, delay);
              } else {
                console.error('Max retry attempts reached for speech recognition');
                setError('Speech recognition failed to maintain connection');
              }
            }
          };

          newRecognition.onresult = (event: SpeechRecognitionEvent) => {
            console.log('Received speech recognition result');
            let finalTranscript = '';
            let interimTranscript = '';

            for (let i = event.resultIndex; i < event.results.length; i++) {
              const transcript = event.results[i][0].transcript;
              if (event.results[i].isFinal) {
                finalTranscript += transcript + ' ';
                console.log('Final transcript:', finalTranscript);
              } else {
                interimTranscript += transcript;
                console.log('Interim transcript:', interimTranscript);
              }
            }

            setTranscription(prev => {
              const newTranscript = prev + finalTranscript;
              return newTranscript + (interimTranscript ? ` ${interimTranscript}` : '');
            });
          };

          newRecognition.onerror = (event: SpeechRecognitionErrorEvent) => {
            console.error('Speech recognition error:', event.error);
            
            // Don't set error state for aborted errors as they're expected during cleanup
            if (event.error !== 'aborted') {
              setError(`Speech recognition error: ${event.error}`);
            }
            
            if (event.error === 'no-speech' || event.error === 'audio-capture' || event.error === 'network') {
              console.log('Attempting to restart speech recognition after error...');
              if (retryCount < maxRetries) {
                retryCount++;
                const delay = Math.min(1000 * Math.pow(2, retryCount), 5000);
                cleanupTimeoutRef.current = setTimeout(() => {
                  if (isRecording && !isPaused && newRecognition && !isNavigatingRef.current) {
                    try {
                      newRecognition.start();
                      console.log(`Speech recognition restart after error attempt ${retryCount} (delayed ${delay}ms)`);
                    } catch (err) {
                      console.error('Failed to restart speech recognition after error:', err);
                      if (retryCount < maxRetries) {
                        cleanupTimeoutRef.current = setTimeout(() => {
                          initializeRecognition(); // Try reinitializing with delay
                        }, delay);
                      }
                    }
                  }
                }, delay);
              }
            }
          };

          return newRecognition;
        } catch (err) {
          console.error('Failed to initialize speech recognition:', err);
          throw err;
        }
      };

      // Initialize and start speech recognition
      recognition = initializeRecognition();
      if (!recognition) {
        throw new Error('Failed to initialize speech recognition');
      }

      try {
        recognition.start();
        recognitionRef.current = recognition;
        console.log('Speech recognition started and reference set');
      } catch (err) {
        console.error('Failed to start speech recognition:', err);
        setError('Failed to start speech recognition: ' + (err instanceof Error ? err.message : String(err)));
        throw err;
      }

      // Get supported MIME types
      let mimeType = 'audio/webm';
      if (MediaRecorder.isTypeSupported('audio/webm;codecs=opus')) {
        mimeType = 'audio/webm;codecs=opus';
      } else if (MediaRecorder.isTypeSupported('audio/mp4')) {
        mimeType = 'audio/mp4';
      } else if (MediaRecorder.isTypeSupported('audio/ogg;codecs=opus')) {
        mimeType = 'audio/ogg;codecs=opus';
      }

      const mediaRecorder = new MediaRecorder(stream, {
        mimeType,
        audioBitsPerSecond: 128000
      });

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = () => {
        stream.getTracks().forEach(track => track.stop());
        if (timer) {
          clearInterval(timer);
          setTimer(null);
        }
        if (recognitionRef.current) {
          try {
            const currentRecognition = recognitionRef.current;
            currentRecognition.onend = null;
            currentRecognition.onerror = null;
            currentRecognition.onresult = null;
            currentRecognition.onstart = null;
            currentRecognition.stop();
            currentRecognition.abort();
            console.log('Speech recognition stopped in mediaRecorder.onstop');
          } catch (err) {
            console.error('Error stopping speech recognition:', err);
          }
          recognitionRef.current = null;
        }
      };

      mediaRecorder.start(1000); // Collect data every second
      setMediaRecorder(mediaRecorder);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to start recording';
      setError(errorMessage);
      console.error('Start recording error:', err);
      throw err;
    }
  };

  const pauseRecording = useCallback(() => {
    try {
      if (mediaRecorder && mediaRecorder.state === 'recording') {
        mediaRecorder.pause();
        setIsPaused(true);
        // Pause the timer
        if (timer) {
          clearInterval(timer);
          setTimer(null);
        }
        // Pause speech recognition
        if (recognitionRef.current) {
          recognitionRef.current.stop();
        }
      }
    } catch (err) {
      setError('Failed to pause recording: ' + (err as Error).message);
      console.error('Pause error:', err);
    }
  }, [mediaRecorder, timer]);

  const resumeRecording = useCallback(() => {
    try {
      if (mediaRecorder && mediaRecorder.state === 'paused') {
        mediaRecorder.resume();
        setIsPaused(false);
        // Resume the timer
        const intervalId = setInterval(() => {
          setRecordingTime((prev) => prev + 1);
        }, 1000);
        setTimer(intervalId);
        // Resume speech recognition
        if (recognitionRef.current) {
          recognitionRef.current.start();
        }
      }
    } catch (err) {
      setError('Failed to resume recording: ' + (err as Error).message);
      console.error('Resume error:', err);
    }
  }, [mediaRecorder]);

  const stopRecording = useCallback(async () => {
    return new Promise<{ audio: Blob; transcription: string }>((resolve, reject) => {
      try {
        console.log('Stopping recording...');
        
        // Stop speech recognition first
        if (recognitionRef.current) {
          console.log('Stopping speech recognition...');
          try {
            const currentRecognition = recognitionRef.current;
            // Remove all event listeners first
            currentRecognition.onend = null;
            currentRecognition.onerror = null;
            currentRecognition.onresult = null;
            currentRecognition.onstart = null;
            // Then stop it
            currentRecognition.stop();
            // Finally abort it
            currentRecognition.abort();
            console.log('Speech recognition stopped and aborted');
          } catch (err) {
            console.error('Error stopping speech recognition:', err);
          }
          recognitionRef.current = null;
        }

        if (!mediaRecorder || mediaRecorder.state === 'inactive') {
          console.log('No active recording found, returning empty result');
          resolve({ 
            audio: new Blob([], { type: 'audio/webm' }), 
            transcription: transcription || '' 
          });
          return;
        }

        // Stop the media recorder
        console.log('Stopping media recorder...');
        try {
          mediaRecorder.stop();
        } catch (err) {
          console.error('Error stopping media recorder:', err);
        }
        
        // Stop all tracks
        mediaRecorder.stream.getTracks().forEach(track => {
          console.log('Stopping track:', track.label);
          track.stop();
        });
        
        // Update state
        setIsRecording(false);
        setIsPaused(false);
        
        if (timer) {
          clearInterval(timer);
          setTimer(null);
        }
        setRecordingTime(0);

        // Create audio blob
        const audioBlob = new Blob(audioChunksRef.current, { type: mediaRecorder.mimeType });
        if (process.env.NODE_ENV === 'development') {
          console.log('Recording completed:', {
            duration: `${Math.floor(audioBlob.size / 128000)} seconds`,
            size: `${Math.round(audioBlob.size / 1024)}KB`,
            chunks: audioChunksRef.current.length
          });
        }

        if (audioBlob.size === 0) {
          throw new Error('No audio data recorded');
        }

        // Clear any pending timeouts
        if (cleanupTimeoutRef.current) {
          clearTimeout(cleanupTimeoutRef.current);
          cleanupTimeoutRef.current = null;
        }

        resolve({ audio: audioBlob, transcription });
      } catch (err) {
        const errorMessage = err instanceof Error ? err.message : 'Unknown error occurred';
        setError('Failed to stop recording: ' + errorMessage);
        console.error('Stop recording error:', err);
        reject(err);
      }
    });
  }, [mediaRecorder, timer, transcription]);

  return {
    isRecording,
    isPaused,
    recordingTime,
    transcription,
    startRecording,
    stopRecording,
    pauseRecording,
    resumeRecording,
    error
  };
} 