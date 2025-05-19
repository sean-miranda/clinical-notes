'use client';

import { useState, useRef, useCallback } from 'react';
import { SpeechRecognition } from '@/types/speech-recognition';

export interface UseVoiceRecorderReturn {
  startRecording: () => Promise<void>;
  stopRecording: () => Promise<{ transcription: string }>;
  isRecording: boolean;
  transcript: string;
  interimTranscript: string;
  error: string | null;
  setTranscript: (value: string | ((prev: string) => string)) => void;
  setInterimTranscript: (value: string | ((prev: string) => string)) => void;
  setError: (error: string | null) => void;
  recognitionRef: React.MutableRefObject<SpeechRecognition | null>;
}

export function useVoiceRecorder(): UseVoiceRecorderReturn {
  const [isRecording, setIsRecording] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [error, setError] = useState<string | null>(null);
  const recognitionRef = useRef<SpeechRecognition | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const isStartingRef = useRef(false);
  const lastFinalTranscriptRef = useRef('');

  const cleanup = useCallback(() => {
    if (recognitionRef.current) {
      recognitionRef.current.stop();
      recognitionRef.current = null;
    }

    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
      mediaRecorderRef.current = null;
    }

    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }

    audioChunksRef.current = [];
    isStartingRef.current = false;
    lastFinalTranscriptRef.current = '';
  }, []);

  const startRecording = useCallback(async () => {
    try {
      if (isRecording || isStartingRef.current) {
        console.log('Recording is already in progress or starting');
        return;
      }

      isStartingRef.current = true;
      console.log('Requesting microphone access...');
      
      const stream = await navigator.mediaDevices.getUserMedia({ 
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          sampleRate: 16000, // Optimize for speech recognition
        } 
      });
      streamRef.current = stream;
      
      // Initialize speech recognition
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      const recognition = new SpeechRecognition();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = 'en-US';
      recognition.maxAlternatives = 1; // Only get the most likely result

      recognition.onresult = (event) => {
        let finalTranscript = '';
        let interimTranscript = '';

        for (let i = event.resultIndex; i < event.results.length; i++) {
          const transcript = event.results[i][0].transcript;
          if (event.results[i].isFinal) {
            finalTranscript += transcript;
          } else {
            interimTranscript += transcript;
          }
        }

        // Update the display transcript with both final and interim results
        if (finalTranscript) {
          setTranscript(prev => {
            const newTranscript = prev + ' ' + finalTranscript;
            lastFinalTranscriptRef.current = finalTranscript;
            return newTranscript;
          });
          // Clear interim transcript when we get a final result
          setInterimTranscript('');
        } else if (interimTranscript) {
          // Show interim results immediately
          setInterimTranscript(interimTranscript);
        }
      };

      recognition.onerror = (event) => {
        console.error('Speech recognition error:', event.error);
        setError(`Speech recognition error: ${event.error}`);
        cleanup();
        setIsRecording(false);
      };

      recognition.onend = () => {
        // Only restart if we're still recording and haven't been cleaned up
        if (isRecording && recognitionRef.current === recognition) {
          try {
            recognition.start();
          } catch (err) {
            console.error('Error restarting recognition:', err);
            // If restart fails, try to recover after a short delay
            setTimeout(() => {
              if (isRecording && recognitionRef.current === recognition) {
                recognition.start();
              }
            }, 100);
          }
        }
      };

      // Initialize media recorder with optimized settings
      const mediaRecorder = new MediaRecorder(stream, {
        mimeType: 'audio/webm;codecs=opus',
        audioBitsPerSecond: 16000
      });
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = async () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        console.log('Recording completed:', {
          duration: `${Math.round(audioBlob.size / 1024)} seconds`,
          size: `${Math.round(audioBlob.size / 1024)}KB`,
          chunks: audioChunksRef.current.length
        });
      };

      // Start recording with smaller timeslice for more frequent updates
      mediaRecorder.start(1000); // Get data every second
      recognition.start();
      recognitionRef.current = recognition;
      setIsRecording(true);
      setError(null);
      isStartingRef.current = false;

    } catch (err) {
      console.error('Error starting recording:', err);
      cleanup();
      setError('Failed to start recording');
      setIsRecording(false);
      isStartingRef.current = false;
      throw err;
    }
  }, [isRecording, cleanup]);

  const stopRecording = useCallback(async () => {
    try {
      if (!isRecording) {
        return { transcription: transcript };
      }

      cleanup();
      setIsRecording(false);
      return { transcription: transcript };
    } catch (err) {
      console.error('Error stopping recording:', err);
      cleanup();
      setError('Failed to stop recording');
      setIsRecording(false);
      throw err;
    }
  }, [isRecording, transcript, cleanup]);

  return {
    startRecording,
    stopRecording,
    isRecording,
    transcript,
    interimTranscript,
    error,
    setTranscript,
    setInterimTranscript,
    setError,
    recognitionRef
  };
} 