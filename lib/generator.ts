import type { Profile, EmailMessage } from './types';
import { loadConfig } from './config';
import { buildGeneratePrompt } from './prompts';

export async function callOllama(prompt: string, model: string, temperature?: number): Promise<string> {
  const config = loadConfig();
  const url = `${config.llm.ollamaUrl}/api/generate`;

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      prompt,
      stream: false,
      temperature: temperature ?? config.llm.temperature,
    }),
    signal: AbortSignal.timeout(120_000),
  });

  if (!response.ok) {
    const text = await response.text();
    if (text.includes('model not found')) {
      throw new Error(`Model "${model}" not found in Ollama`);
    }
    throw new Error(`Ollama returned status ${response.status}: ${text}`);
  }

  const data = await response.json();
  return (data as { response: string }).response;
}

export async function generateReply(profile: Profile, email: EmailMessage, model: string): Promise<string> {
  const prompt = buildGeneratePrompt(profile, email);
  return callOllama(prompt, model);
}
