import { getAppConfig } from 'constants/config';
import posthog from 'posthog-js';

export class AnalyticsService {
  private constructor() {}

  public static init(): void {
    const config = getAppConfig().posthog;
    if (config) {
      posthog.init(config.token, { api_host: config.api_host });
    }
  }
}
