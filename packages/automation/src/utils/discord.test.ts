import { expect, test } from 'vitest';
import {
  DISCORD_CONTENT_MAX,
  fitDiscordContent,
  notificationHeader,
} from './discord';

test('the header links the task to its run on the dashboard, when there is one', () => {
  expect(
    notificationHeader(
      'temple/compliance-flag-sepolia',
      'https://overlord.example/task/T-42',
      ['@Tsy Ops']
    )
  ).toBe(
    '**[temple/compliance-flag-sepolia](<https://overlord.example/task/T-42>)**\n@Tsy Ops'
  );
  expect(
    notificationHeader('temple/compliance-ingest-manual', undefined, [])
  ).toBe('**temple/compliance-ingest-manual**');
});

test('content Discord accepts is posted unchanged', () => {
  const content = 'x'.repeat(DISCORD_CONTENT_MAX);
  expect(fitDiscordContent(content)).toBe(content);
});

test('longer content is cut to fit, saying how much was cut', () => {
  const content = 'x'.repeat(5000);
  const fitted = fitDiscordContent(content);
  expect(fitted.length).toBeLessThanOrEqual(DISCORD_CONTENT_MAX);
  const cut = Number(fitted.match(/\((\d+) characters truncated/)?.[1]);
  const kept = fitted.slice(0, fitted.indexOf('\n…'));
  expect(kept).toBe('x'.repeat(5000 - cut));
  expect(fitted).toContain('check the logs for the full message');
});
