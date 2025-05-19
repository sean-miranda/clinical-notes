'use client';

import { createContext, useContext, ReactNode } from 'react';
import { useVoiceRecorder } from '@/hooks/useVoiceRecorder';

export interface VoiceRecorderContextType {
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

const VoiceRecorderContext = createContext<VoiceRecorderContextType | null>(null);

export function VoiceRecorderProvider({ children }: { children: ReactNode }) {
  const voiceRecorder = useVoiceRecorder();

  return (
    <VoiceRecorderContext.Provider value={voiceRecorder}>
      {children}
    </VoiceRecorderContext.Provider>
  );
}

export function useVoiceRecorderContext() {
  const context = useContext(VoiceRecorderContext);
  if (!context) {
    throw new Error('useVoiceRecorderContext must be used within a VoiceRecorderProvider');
  }
  return context;
} 