import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import dotenv from 'dotenv';

const loadedEnvPaths = new Set<string>();

/**
 * Walk upward from `startDir` and load each `.env` found, farthest ancestor first
 * (so repo-root values apply before package-local overrides; dotenv does not overwrite set keys).
 */
function loadDotenvWalkingUp(startDir: string): void {
  let dir = resolve(startDir);
  const found: string[] = [];
  for (let i = 0; i < 16; i++) {
    const candidate = resolve(dir, '.env');
    if (existsSync(candidate)) {
      found.push(candidate);
    }
    const parent = resolve(dir, '..');
    if (parent === dir) {
      break;
    }
    dir = parent;
  }
  for (const path of found.reverse()) {
    const key = resolve(path);
    if (loadedEnvPaths.has(key)) {
      continue;
    }
    loadedEnvPaths.add(key);
    dotenv.config({ path: key, quiet: true });
  }
}

loadDotenvWalkingUp(dirname(fileURLToPath(import.meta.url)));
loadDotenvWalkingUp(process.cwd());
dotenv.config({ quiet: true });

const EnvSchema = z.object({
  CONTENTFUL_MANAGEMENT_ACCESS_TOKEN: z
    .string()
    .describe('Contentful CMA token'),
  CONTENTFUL_HOST: z
    .string()
    .optional()
    .default('api.contentful.com')
    .describe('Contentful API host'),
  APP_ID: z.string().optional().describe('Contentful App ID'),
  SPACE_ID: z.string().optional().describe('Contentful Space ID'),
  ENVIRONMENT_ID: z
    .string()
    .optional()
    .default('master')
    .describe('Contentful environment ID'),
  ORGANIZATION_ID: z.string().optional().describe('Contentful organization ID'),
});

export const env = EnvSchema.safeParse(process.env);

if (!env.success && process.env['TEST_TYPE'] !== 'unit') {
  console.error('Invalid environment variables', env.error.format());
  process.exit(1);
}
