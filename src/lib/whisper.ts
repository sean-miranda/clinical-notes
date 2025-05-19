import { pipeline } from '@xenova/transformers';

let whisper: any = null;

export async function initWhisper() {
  if (!whisper) {
    whisper = await pipeline('automatic-speech-recognition', 'Xenova/whisper-tiny.en');
  }
  return whisper;
}

export async function transcribeAudio(audioData: Float32Array): Promise<string> {
  const whisper = await initWhisper();
  const result = await whisper(audioData, {
    chunk_length_s: 30,
    stride_length_s: 5,
    language: 'english',
    task: 'transcribe',
  });
  return result.text;
}

export async function transcribeAudioFile(file: File): Promise<string> {
  const whisper = await initWhisper();
  const result = await whisper(file, {
    chunk_length_s: 30,
    stride_length_s: 5,
    language: 'english',
    task: 'transcribe',
  });
  return result.text;
} 