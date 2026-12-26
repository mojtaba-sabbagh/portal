import dotenv from 'dotenv';

// Load .env.local first (Next.js convention: it overrides .env for local dev),
// then .env as a fallback. Variables already set in the real environment always win.
dotenv.config({ path: '.env.local' });
dotenv.config();

const fallbackUrl =
  process.env.DB_HOST && process.env.DB_USER && process.env.DB_NAME
    ? `postgresql://${process.env.DB_USER}:${encodeURIComponent(process.env.DB_PASSWORD || '')}@${process.env.DB_HOST}:${process.env.DB_PORT || '5432'}/${process.env.DB_NAME}?schema=public`
    : undefined;

export default {
  datasource: {
    url: process.env.DATABASE_URL || fallbackUrl,
  },
};
