import { z } from "zod";

const envSchema = z.object({
  TURSO_DATABASE_URL: z.string().min(1).default("file:.data/local.db"),
  TURSO_AUTH_TOKEN: z.string().optional(),
  STORAGE_DIR: z.string().min(1).default(".data/media"),
  API_HOST: z.string().min(1).default("0.0.0.0"),
  API_PORT: z.coerce.number().int().positive().default(3001),
  EXPO_PUBLIC_API_URL: z.string().url().optional(),
  OPENAI_API_KEY: z.string().optional(),
  OPENAI_BASE_URL: z.string().url().default("https://api.openai.com/v1"),
  LLM_MODEL: z.string().default("gpt-4o-mini"),
  TRANSCRIBE_MODEL: z.string().default("whisper-1"),
});

export type Env = z.infer<typeof envSchema>;

export const env: Env = envSchema.parse(process.env);
