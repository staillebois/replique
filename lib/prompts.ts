import type { Profile, EmailMessage } from './types';

export const LEARN_PROMPT = `Analyze the following email sent by the user and extract their writing style.

Email:
{email_text}

Return a JSON object with exactly these keys:
- "tone": "formal", "casual", or "neutral"
- "greeting": the greeting phrase used (e.g., "Hi", "Hello", "Dear")
- "signature": the signature phrase used (e.g., "Best regards", "Cheers")
- "avgLength": average sentence length in words (number)
- "traits": array of stylistic trait strings (e.g., ["concise", "professional", "uses bullet points"])

Only return the JSON object, no other text.`;

export function buildLearnPrompt(emailText: string): string {
  return LEARN_PROMPT.replace('{email_text}', emailText);
}

export const GENERATE_PROMPT = `You are writing a draft reply on behalf of {user_name}.

USER'S WRITING STYLE:
- Tone: {tone}
- Typical greeting: {greeting}
- Typical signature: {signature}
- Average length: {avg_length} words
- Traits: {traits}

EMAIL TO REPLY TO:
From: {sender}
Subject: {subject}
{body}

INSTRUCTIONS:
1. Imitate the user's writing style exactly.
2. Write only the reply body (greeting, body, signature).
3. Generate exactly 1 draft reply. Do not add extra options or variants.
4. Keep the same language as the received email.`;

export function buildGeneratePrompt(profile: Profile, email: EmailMessage): string {
  return GENERATE_PROMPT
    .replace('{user_name}', email.from.name || email.from.address)
    .replace('{tone}', profile.tone)
    .replace('{greeting}', profile.greeting)
    .replace('{signature}', profile.signature)
    .replace('{avg_length}', String(profile.avgLength))
    .replace('{traits}', profile.traits.join(', '))
    .replace('{sender}', `${email.from.name} <${email.from.address}>`)
    .replace('{subject}', email.subject)
    .replace('{body}', email.text);
}
