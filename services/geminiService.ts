
import { GoogleGenAI } from "@google/genai";
import { Language } from "../types";

export async function fetchBananaWisdom(score: number, distance: number, language: Language) {
  // Always use process.env.API_KEY directly when initializing the GoogleGenAI client instance.
  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
  
  const targetLanguage = language === 'pt' ? 'Portuguese' : 'English';
  
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: `The player just scored ${score} points and traveled ${Math.floor(distance)} meters in a platformer game called "Banana Dash". Provide a short, funny, 1-sentence "Banana Wisdom" or a pun based on this performance. IMPORTANT: Provide the response ONLY in ${targetLanguage}. Be extremely punny.`,
      config: {
        temperature: 0.9,
      }
    });
    
    // The response.text property directly returns the string output.
    return response.text?.trim() || (language === 'pt' ? "Fique amarelo, meu amigo." : "Stay yellow, my friend.");
  } catch (error) {
    console.error("Gemini Error:", error);
    return language === 'pt' ? "Até uma banana machucada ainda é uma banana." : "Even a bruised banana is still a banana.";
  }
}
