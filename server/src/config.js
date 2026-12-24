import 'dotenv/config';
import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  MONGO_URI: z.string().startsWith('mongodb').default('mongodb://127.0.0.1:27017/drillbook'),
  JWT_SECRET: z.string().min(32, 'must be at least 32 characters'),
  SESSION_DAYS: z.coerce.number().positive().default(7),
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),
});

const parsed = schema.safeParse(process.env);

// Refuse to start half-configured: a clear message now beats a strange bug later.
if (!parsed.success) {
  const problems = parsed.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`).join('\n');
  throw new Error(`Invalid environment. Copy server/.env.example to server/.env.\n${problems}`);
}

export const config = parsed.data;
export const isProduction = config.NODE_ENV === 'production';
