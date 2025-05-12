import { NextResponse } from 'next/server';
import { Groq } from 'groq-sdk';

// Initialize Groq client
const groq = new Groq({
  apiKey: process.env.GROQ_API_KEY,
});

export async function POST(request: Request) {
  try {
    const { transcription } = await request.json();

    if (!transcription.trim()) {
      return NextResponse.json(
        { error: 'Empty transcription' },
        { status: 400 }
      );
    }

    const response = await groq.chat.completions.create({
      model: "llama3-70b-8192", // Using Llama 3 70B model with 8K context window
      messages: [
        {
          role: "system",
          content: `You are a medical transcription assistant. Your task is to analyze medical consultation transcripts and generate a structured summary.

IMPORTANT: You must respond with a valid JSON object containing exactly two fields:
1. "summary": A single string containing a concise medical summary
2. "patientHistory": An array of strings containing key medical points

Example response:
{
  "summary": "Patient presents with hypertension. Current treatment includes Lisinopril and Atorvastatin.",
  "patientHistory": [
    "Diagnosed with hypertension",
    "Currently taking Lisinopril",
    "Currently taking Atorvastatin"
  ]
}

Focus on extracting:
- Medical conditions
- Current medications
- Treatment plans
- Key symptoms
- Relevant medical history

DO NOT include any text before or after the JSON object.`
        },
        {
          role: "user",
          content: transcription
        }
      ],
      temperature: 0.3, // Lower temperature for more consistent output
      max_tokens: 500,
      response_format: { type: "json_object" }
    });

    const content = response.choices[0]?.message?.content;
    if (!content) {
      throw new Error('No response from Groq');
    }

    try {
      const result = JSON.parse(content);
      return NextResponse.json({
        summary: result.summary || 'Unable to generate summary',
        patientHistory: Array.isArray(result.patientHistory) ? result.patientHistory : []
      });
    } catch (parseError) {
      console.error('Failed to parse Groq response:', parseError);
      // If parsing fails, try to extract summary from the raw content
      const summary = content.split('\n')[0] || 'Unable to generate summary';
      return NextResponse.json({
        summary,
        patientHistory: []
      });
    }
  } catch (error) {
    console.error('Error generating summary:', error);
    
    // Return a more specific error message
    let errorMessage = 'Failed to generate summary';
    let statusCode = 500;

    if (error instanceof Error) {
      errorMessage = error.message;
      // Check for specific error types
      if (errorMessage.includes('model_not_found')) {
        statusCode = 400;
      } else if (errorMessage.includes('invalid_api_key')) {
        statusCode = 401;
      } else if (errorMessage.includes('model_decommissioned')) {
        statusCode = 400;
      }
    }

    return NextResponse.json(
      { 
        error: errorMessage,
        summary: 'Unable to generate AI summary. Please review the transcription manually.',
        patientHistory: []
      },
      { status: statusCode }
    );
  }
} 