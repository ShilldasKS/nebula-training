
import { GoogleGenAI, Type } from "@google/genai";
import { SYSTEM_INSTRUCTION } from "../constants";
import { UserRole, QuizQuestion } from "../types";

// Always initialize with the environment variable
const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

export async function generateWelcomeMessage(role: UserRole) {
  // Use gemini-3-flash-preview for quick text generation
  const response = await ai.models.generateContent({
    model: 'gemini-3-flash-preview',
    contents: `Write a short, fun introduction to Nebula Innovations for a new ${role}. Mention our culture of being 'Pro-Witty'. Keep it under 80 words and use emojis.`,
    config: {
      systemInstruction: SYSTEM_INSTRUCTION,
    },
  });
  return response.text;
}

export async function generateTopicContent(topic: string, role: UserRole) {
  // Use gemini-3-flash-preview for educational content
  const response = await ai.models.generateContent({
    model: 'gemini-3-flash-preview',
    contents: `Explain the topic "${topic}" to a new hire in the ${role} role. Provide clear guidelines, key rules, and fun tips. Use bullet points and keep it concise but informative.`,
    config: {
      systemInstruction: SYSTEM_INSTRUCTION,
    },
  });
  return response.text;
}

export async function generateQuizQuestions(role: UserRole, topics: string[]): Promise<QuizQuestion[]> {
  // Use gemini-3-pro-preview for complex tasks like structured JSON generation
  const response = await ai.models.generateContent({
    model: 'gemini-3-pro-preview',
    contents: `Generate 10 multiple-choice questions for a ${role} onboarding quiz based on these topics: ${topics.join(', ')}. 
    Each question must have exactly 4 options. 
    Ensure the questions test practical understanding of how a ${role} would interact with these policies.`,
    config: {
      systemInstruction: SYSTEM_INSTRUCTION,
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            q: { type: Type.STRING, description: 'The question text' },
            options: { 
              type: Type.ARRAY, 
              items: { type: Type.STRING },
              description: 'Four plausible options'
            },
            correct: { type: Type.STRING, description: 'The exact string of the correct option' }
          },
          required: ['q', 'options', 'correct']
        }
      }
    },
  });

  try {
    const text = response.text || '[]';
    return JSON.parse(text);
  } catch (e) {
    console.error("Failed to parse quiz questions", e);
    return [];
  }
}
