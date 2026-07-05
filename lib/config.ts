import type { AppConfig } from './types';
import { getConfig, setConfig as dbSetConfig } from './db';

const DEFAULTS: AppConfig = {
  email: {
    imapServer: 'imap.gmail.com',
    username: '',
    password: false,
  },
  llm: {
    model: 'mistral',
    ollamaUrl: 'http://localhost:11434',
    temperature: 0.7,
  },
  defaults: {
    learnLimit: 10,
  },
};

export function loadConfig(): AppConfig {
  const raw = getConfig();
  const passwordSet = !!process.env.EMAIL_PASSWORD;

  return {
    email: {
      imapServer: raw['email.imapServer'] || DEFAULTS.email.imapServer,
      username: raw['email.username'] || DEFAULTS.email.username,
      password: passwordSet,
    },
    llm: {
      model: raw['llm.model'] || DEFAULTS.llm.model,
      ollamaUrl: raw['llm.ollamaUrl'] || DEFAULTS.llm.ollamaUrl,
      temperature: raw['llm.temperature'] ? parseFloat(raw['llm.temperature']) : DEFAULTS.llm.temperature,
    },
    defaults: {
      learnLimit: raw['defaults.learnLimit'] ? parseInt(raw['defaults.learnLimit'], 10) : DEFAULTS.defaults.learnLimit,
    },
  };
}

export function saveConfig(config: Partial<AppConfig>): void {
  if (config.email) {
    if (config.email.imapServer !== undefined) dbSetConfig('email.imapServer', config.email.imapServer);
    if (config.email.username !== undefined) dbSetConfig('email.username', config.email.username);
  }
  if (config.llm) {
    if (config.llm.model !== undefined) dbSetConfig('llm.model', config.llm.model);
    if (config.llm.ollamaUrl !== undefined) dbSetConfig('llm.ollamaUrl', config.llm.ollamaUrl);
    if (config.llm.temperature !== undefined) dbSetConfig('llm.temperature', String(config.llm.temperature));
  }
  if (config.defaults) {
    if (config.defaults.learnLimit !== undefined) dbSetConfig('defaults.learnLimit', String(config.defaults.learnLimit));
  }
}

export function getPasswordStatus(): boolean {
  return !!process.env.EMAIL_PASSWORD;
}
