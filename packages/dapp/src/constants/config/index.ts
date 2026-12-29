import type { AppConfig } from './types';
import preview from './preview';
import production from './production';

export function getAppConfig(): AppConfig {
  switch (import.meta.env.VITE_ENV) {
    case 'production':
      return production;
    case 'preview':
      return preview;
    default:
      throw new Error(`Invalid VITE_ENV: ${import.meta.env.VITE_ENV}`);
  }
}
