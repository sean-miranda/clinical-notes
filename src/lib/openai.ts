'use client';

export async function generateMedicalSummary(transcription: string) {
  try {
    if (!transcription.trim()) {
      throw new Error('Empty transcription');
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 30000); // 30 second timeout

    try {
      const response = await fetch('/api/summary', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ transcription }),
        signal: controller.signal
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || 'Failed to generate summary');
      }

      const data = await response.json();
      return {
        summary: data.summary || 'Unable to generate summary',
        patientHistory: Array.isArray(data.patientHistory) ? data.patientHistory : []
      };
    } catch (fetchError: unknown) {
      if (fetchError instanceof Error && fetchError.name === 'AbortError') {
        throw new Error('Request timed out. Please try again.');
      }
      throw fetchError;
    } finally {
      clearTimeout(timeoutId);
    }
  } catch (error) {
    console.error('Error generating summary:', error);
    return {
      summary: error instanceof Error ? error.message : 'Unable to generate AI summary. Please review the transcription manually.',
      patientHistory: []
    };
  }
} 