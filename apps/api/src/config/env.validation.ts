import { z } from 'zod';

const DEV_ACCESS_SECRET = 'dev-only-change-me-codecrush-access-secret-key-2026';
const DEV_REFRESH_SECRET = 'dev-only-change-me-codecrush-refresh-secret-key-2026';
const DEV_EXTENSION_ACCESS_SECRET = 'dev-only-change-me-codecrush-extension-access-secret-2026';
const DEV_EXTENSION_REFRESH_SECRET = 'dev-only-change-me-codecrush-extension-refresh-secret-2026';

function parseBooleanFlag(defaultValue: boolean) {
  return z
    .union([z.boolean(), z.string()])
    .optional()
    .transform((val) => {
      if (val === undefined) return defaultValue;
      if (typeof val === 'boolean') return val;
      const lower = val.trim().toLowerCase();
      if (lower === 'true' || lower === '1' || lower === 'yes') return true;
      if (lower === 'false' || lower === '0' || lower === 'no' || lower === '') return false;
      return defaultValue;
    });
}

export const EnvSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    APP_ENV: z.enum(['development', 'test', 'staging', 'production']).default('development'),
    PROCESS_ROLE: z.enum(['api', 'worker', 'all']).default('api'),
    PORT: z.coerce.number().int().min(1).max(65535).optional(),
    API_PORT: z.coerce.number().int().min(1).max(65535).default(3001),
    APP_PUBLIC_URL: z.string().url().default('http://localhost:5173'),
    API_PUBLIC_URL: z.string().url().default('http://localhost:3001'),
    CORS_ORIGIN: z.string().default('http://localhost:5173'),
    TRUST_PROXY: parseBooleanFlag(false),
    REQUEST_BODY_LIMIT: z.string().trim().min(2).max(20).default('1mb'),
    LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
    SLOW_QUERY_THRESHOLD_MS: z.coerce.number().int().min(10).max(30000).default(200),

    DATABASE_URL: z
      .string()
      .min(1)
      .default('postgresql://postgres:postgres@localhost:5432/codecrush?schema=public'),

    JWT_ACCESS_SECRET: z.string().min(16).default(DEV_ACCESS_SECRET),
    JWT_REFRESH_SECRET: z.string().min(16).default(DEV_REFRESH_SECRET),
    JWT_ACCESS_TTL: z.string().min(2).default('15m'),
    JWT_REFRESH_TTL_DAYS: z.coerce.number().int().min(1).max(90).default(7),
    COOKIE_DOMAIN: z
      .string()
      .optional()
      .transform((v) => (v && v.trim().length > 0 ? v.trim() : undefined)),
    COOKIE_SAME_SITE: z.enum(['lax', 'strict', 'none']).default('lax'),

    AVATAR_STORAGE_DRIVER: z.enum(['local', 's3']).default('local'),
    ALLOW_EPHEMERAL_AVATAR_STORAGE: parseBooleanFlag(false),
    UPLOAD_DIR: z.string().min(1).default('uploads/avatars'),
    S3_BUCKET_NAME: z
      .string()
      .optional()
      .transform((v) => (v && v.trim().length > 0 ? v.trim() : undefined)),
    S3_REGION: z.string().min(2).default('ap-south-1'),
    S3_ENDPOINT: z
      .string()
      .optional()
      .transform((v) => (v && v.trim().length > 0 ? v.trim().replace(/\/+$/, '') : undefined)),
    S3_FORCE_PATH_STYLE: parseBooleanFlag(false),
    S3_AVATAR_PREFIX: z.string().min(1).max(80).default('avatars'),
    S3_PUBLIC_BASE_URL: z
      .string()
      .optional()
      .transform((v) => (v && v.trim().length > 0 ? v.trim().replace(/\/+$/, '') : undefined)),
    S3_SIGNED_URL_TTL_SECONDS: z.coerce.number().int().min(30).max(3600).default(300),

    EMAIL_PROVIDER: z.enum(['none', 'console', 'ses']).default('none'),
    EMAIL_FROM_ADDRESS: z
      .string()
      .optional()
      .transform((v) => (v && v.trim().length > 0 ? v.trim() : undefined)),
    SES_REGION: z.string().min(2).default('ap-south-1'),
    EMAIL_VERIFY_TTL_MINUTES: z.coerce.number().int().min(5).max(1440).default(60),
    PASSWORD_RESET_TTL_MINUTES: z.coerce.number().int().min(5).max(240).default(30),
    REQUIRE_EMAIL_VERIFICATION: parseBooleanFlag(false),

    AUTH_RATE_LIMIT_TTL_MS: z.coerce.number().int().min(1000).default(60000),
    AUTH_RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(20),

    MONGODB_URI: z
      .string()
      .optional()
      .transform((v) => (v && v.trim().length > 0 ? v.trim() : undefined)),
    MONGODB_DB_NAME: z.string().min(1).default('codecrush'),

    CODEFORCES_API_BASE_URL: z.string().url().default('https://codeforces.com/api'),
    CODEFORCES_MIN_INTERVAL_MS: z.coerce.number().int().min(0).max(30000).default(2100),
    CODEFORCES_TIMEOUT_MS: z.coerce.number().int().min(500).max(30000).default(8000),
    CODEFORCES_RETRY_DELAY_MS: z.coerce.number().int().min(10).max(10000).default(400),
    CODEFORCES_RATE_LIMIT_BACKOFF_MS: z.coerce.number().int().min(10).max(30000).default(2500),
    CODEFORCES_PROFILE_CACHE_TTL_MS: z.coerce.number().int().min(1000).default(2700000),
    CODEFORCES_RATING_CACHE_TTL_MS: z.coerce.number().int().min(1000).default(1200000),
    CODEFORCES_NEGATIVE_CACHE_TTL_MS: z.coerce.number().int().min(1000).default(120000),
    CODEFORCES_SUBMISSION_PAGE_SIZE: z.coerce.number().int().min(1).max(1000).default(100),
    CODEFORCES_SUBMISSION_MAX_PAGES: z.coerce.number().int().min(1).max(20).default(5),

    LEETCODE_GRAPHQL_URL: z.string().url().default('https://leetcode.com/graphql'),
    LEETCODE_MIN_INTERVAL_MS: z.coerce.number().int().min(0).max(30000).default(800),
    LEETCODE_TIMEOUT_MS: z.coerce.number().int().min(500).max(30000).default(8000),
    LEETCODE_SUBMISSION_LIMIT: z.coerce.number().int().min(1).max(50).default(20),

    CHALLENGE_LAUNCH_TTL_HOURS: z.coerce.number().int().min(1).max(168).default(24),
    JWT_EXTENSION_ACCESS_SECRET: z.string().min(16).default(DEV_EXTENSION_ACCESS_SECRET),
    JWT_EXTENSION_REFRESH_SECRET: z.string().min(16).default(DEV_EXTENSION_REFRESH_SECRET),
    JWT_EXTENSION_ACCESS_TTL: z.string().min(2).default('15m'),
    JWT_EXTENSION_REFRESH_TTL_DAYS: z.coerce.number().int().min(1).max(90).default(30),
    EXTENSION_MAX_INSTALLATIONS: z.coerce.number().int().min(1).max(20).default(5),
    CHROME_EXTENSION_ALLOWED_IDS: z
      .string()
      .optional()
      .transform((v) => (v && v.trim().length > 0 ? v.trim() : undefined)),

    WORKER_INTERVAL_MS: z.coerce.number().int().min(5000).max(3600000).default(60000),
    ENABLE_EMBEDDED_WORKER: parseBooleanFlag(false),
    SEED_INCLUDE_DEMO: parseBooleanFlag(true),
  })
  .superRefine((env, ctx) => {
    if (env.COOKIE_SAME_SITE === 'none' && env.NODE_ENV !== 'production') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['COOKIE_SAME_SITE'],
        message: 'COOKIE_SAME_SITE=none requires NODE_ENV=production so Secure cookies are active',
      });
    }

    if (env.AVATAR_STORAGE_DRIVER === 's3' && !env.S3_BUCKET_NAME) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['S3_BUCKET_NAME'],
        message: 'S3_BUCKET_NAME is required when AVATAR_STORAGE_DRIVER=s3',
      });
    }

    if (env.EMAIL_PROVIDER === 'ses' && !env.EMAIL_FROM_ADDRESS) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['EMAIL_FROM_ADDRESS'],
        message: 'EMAIL_FROM_ADDRESS is required when EMAIL_PROVIDER=ses',
      });
    }

    if (env.NODE_ENV === 'production') {
      if (env.EMAIL_PROVIDER === 'console') {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['EMAIL_PROVIDER'],
          message: 'EMAIL_PROVIDER=console is forbidden in NODE_ENV=production',
        });
      }

      if (env.JWT_ACCESS_SECRET === DEV_ACCESS_SECRET || env.JWT_ACCESS_SECRET.length < 32) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['JWT_ACCESS_SECRET'],
          message: 'JWT_ACCESS_SECRET must be at least 32 characters and non-default in production',
        });
      }
      if (env.JWT_REFRESH_SECRET === DEV_REFRESH_SECRET || env.JWT_REFRESH_SECRET.length < 32) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['JWT_REFRESH_SECRET'],
          message:
            'JWT_REFRESH_SECRET must be at least 32 characters and non-default in production',
        });
      }
      if (env.JWT_ACCESS_SECRET === env.JWT_REFRESH_SECRET) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['JWT_REFRESH_SECRET'],
          message: 'JWT_REFRESH_SECRET must be distinct from JWT_ACCESS_SECRET',
        });
      }
      if (
        env.JWT_EXTENSION_ACCESS_SECRET === DEV_EXTENSION_ACCESS_SECRET ||
        env.JWT_EXTENSION_ACCESS_SECRET.length < 32
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['JWT_EXTENSION_ACCESS_SECRET'],
          message:
            'JWT_EXTENSION_ACCESS_SECRET must be at least 32 characters and non-default in production',
        });
      }
      if (
        env.JWT_EXTENSION_REFRESH_SECRET === DEV_EXTENSION_REFRESH_SECRET ||
        env.JWT_EXTENSION_REFRESH_SECRET.length < 32
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['JWT_EXTENSION_REFRESH_SECRET'],
          message:
            'JWT_EXTENSION_REFRESH_SECRET must be at least 32 characters and non-default in production',
        });
      }
      if (env.JWT_EXTENSION_ACCESS_SECRET === env.JWT_ACCESS_SECRET) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['JWT_EXTENSION_ACCESS_SECRET'],
          message: 'JWT_EXTENSION_ACCESS_SECRET must be distinct from browser JWT_ACCESS_SECRET',
        });
      }

      if (env.DATABASE_URL.includes('YOUR_PASSWORD') || env.DATABASE_URL.includes('REPLACE_')) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['DATABASE_URL'],
          message: 'DATABASE_URL contains placeholder credentials in production',
        });
      }

      if (env.APP_ENV === 'production') {
        if (!env.APP_PUBLIC_URL.startsWith('https://')) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['APP_PUBLIC_URL'],
            message: 'APP_PUBLIC_URL must use https:// in APP_ENV=production',
          });
        }
        if (!env.API_PUBLIC_URL.startsWith('https://')) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['API_PUBLIC_URL'],
            message: 'API_PUBLIC_URL must use https:// in APP_ENV=production',
          });
        }
        if (env.AVATAR_STORAGE_DRIVER !== 's3' && !env.ALLOW_EPHEMERAL_AVATAR_STORAGE) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['AVATAR_STORAGE_DRIVER'],
            message:
              'AVATAR_STORAGE_DRIVER must be s3 in APP_ENV=production unless ALLOW_EPHEMERAL_AVATAR_STORAGE=true is explicitly set',
          });
        }
      }
    }
  });

export type AppEnv = z.infer<typeof EnvSchema>;

export function validateEnv(config: Record<string, unknown>): AppEnv {
  const parsed = EnvSchema.safeParse(config);
  if (!parsed.success) {
    const formatted = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${formatted}`);
  }
  return parsed.data;
}
