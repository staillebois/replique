export interface Profile {
  tone: 'formal' | 'casual' | 'neutral';
  greeting: string;
  signature: string;
  avgLength: number;
  traits: string[];
  sample: string;
}

export interface EmailMessage {
  uid: number;
  subject: string;
  from: { name: string; address: string };
  date: Date;
  text: string;
  html?: string;
  seen: boolean;
}

export interface DraftEmail {
  uid: number;
  to: string;
  subject: string;
  text: string;
  originalEmailUid: number;
  status: 'pending' | 'sent';
  createdAt: Date;
}

export interface AppConfig {
  email: {
    imapServer: string;
    username: string;
    password: boolean;
  };
  llm: {
    model: string;
    ollamaUrl: string;
    temperature: number;
  };
  defaults: {
    learnLimit: number;
  };
}
