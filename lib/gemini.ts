import { GoogleGenerativeAI } from '@google/generative-ai';

const DEFAULT_GEMINI_MODEL = 'gemini-flash-latest';

function getGeminiModel() {
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
        throw new Error('GEMINI_API_KEY is not configured');
    }

    const client = new GoogleGenerativeAI(apiKey);
    return client.getGenerativeModel({
        model: process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL,
    });
}

export async function generateGeminiText(prompt: string, temperature = 0.2): Promise<string> {
    const model = getGeminiModel();
    const result = await model.generateContent({
        contents: [{
            role: 'user',
            parts: [{ text: prompt }],
        }],
        generationConfig: { temperature },
    });

    return result.response.text();
}
