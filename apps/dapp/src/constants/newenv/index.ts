import { AppConfig } from './types';
import { getTestAppConfig } from './test';
import { getProdAppConfig } from './prod';

const ENV = import.meta.env.VITE_ENV;

export function getAppConfig(): AppConfig {
  if (ENV == 'preview') {
    return getTestAppConfig();
  } else if (ENV == 'production') {
    return getProdAppConfig();
  } else {
    throw new Error(`Invalid environment: ${ENV}`);
  }
}
