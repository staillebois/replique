import type { Profile, EmailMessage } from './types';
import { buildLearnPrompt } from './prompts';
import { callOllama } from './generator';

function extractJson(text: string): string {
  const match = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (match) return match[1].trim();
  const jsonMatch = text.match(/\{[\s\S]*\}/);
  if (jsonMatch) return jsonMatch[0];
  return text;
}

function fallbackParse(text: string, sample: string): Profile {
  const toneMatch = text.match(/tone[:\s]+(formal|casual|neutral)/i);
  const greetingMatch = text.match(/greeting[:\s]+["'](.+?)["']/i);
  const signatureMatch = text.match(/signature[:\s]+["'](.+?)["']/i);
  const lengthMatch = text.match(/average[\s_]*sentence[\s_]*length[:\s]*(\d+)/i);
  const traitsMatch = text.match(/traits?[:\s]*\[([^\]]+)\]/i);

  return {
    tone: (toneMatch?.[1]?.toLowerCase() as 'formal' | 'casual' | 'neutral') || 'neutral',
    greeting: greetingMatch?.[1] || '',
    signature: signatureMatch?.[1] || '',
    avgLength: lengthMatch ? parseInt(lengthMatch[1], 10) : 0,
    traits: traitsMatch
      ? traitsMatch[1].split(',').map((t) => t.trim().replace(/["']/g, ''))
      : [],
    sample,
  };
}

export async function learnStyle(emails: EmailMessage[], model: string): Promise<Profile> {
  const emailTexts = emails
    .map(
      (e, i) =>
        `--- Email ${i + 1} ---\nFrom: ${e.from.name} <${e.from.address}>\nSubject: ${e.subject}\nDate: ${e.date}\n\n${e.text}`
    )
    .join('\n\n');

  const prompt = buildLearnPrompt(emailTexts);
  const response = await callOllama(prompt, model);

  try {
    const jsonStr = extractJson(response);
    const parsed = JSON.parse(jsonStr);
    return {
      tone: parsed.tone || 'neutral',
      greeting: parsed.greeting || '',
      signature: parsed.signature || '',
      avgLength: typeof parsed.avgLength === 'number' ? parsed.avgLength : parsed.avg_length || 0,
      traits: Array.isArray(parsed.traits) ? parsed.traits : [],
      sample: emails[0]?.text || '',
    };
  } catch {
    return fallbackParse(response, emails[0]?.text || '');
  }
}
