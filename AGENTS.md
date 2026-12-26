# AI Agent Instructions for Portal SSO

This is a Next.js 16 Single Sign-On (SSO) portal that serves as a central authentication hub for an organization's subsystems. See [README.md](README.md) for project overview and SSO integration guide.

## Quick Start Commands

```bash
# Development
pnpm install         # Install dependencies with pnpm (required)
pnpm dev            # Start dev server on http://localhost:4000 (uses Turbopack)
pnpm build          # Build for production
pnpm start          # Run production server

# Database
pnpm db:setup       # Initialize PostgreSQL schema
pnpm db:migrate     # Migrate data from public/data YAML to database
```

## Architecture Overview

### File Structure & Responsibilities

- **`/app`** — Next.js App Router pages and API routes
  - `/app/admin/(protected)/*` — Admin panel, gated by the route-group server layout
  - `/app/admin/login` — Password fallback for admin sign-in (public)
  - `/app/api/*` — RESTful backend APIs (news, banners, videos, contacts, auth, SSO)
  - `/app/login` — Portal SSO login page (email + one-time code)
  - `/app/sso/authorize` — OAuth-like authorization flow entry point
- **`/components`** — React components (Header, Navbar, News, Videos, etc.)
- **`/lib`** — Utilities: `db.ts` (Prisma client), `mail.ts` (Nodemailer), `sso.ts` (token signing)
- **`/prisma`** — Schema and migrations
- **`/public/data`** — YAML data files (for reference; data now lives in PostgreSQL)
- **`/scripts`** — One-time setup scripts (`setup-db.ts`, `migrate-yaml-to-db.ts`)

### Core Technologies

| Stack | Version | Purpose |
|-------|---------|---------|
| Next.js | 16.2 | Framework with App Router |
| React | 19.2 | UI components |
| TypeScript | 5.7 | Type safety (strict mode required) |
| Prisma | 7.8 | Database ORM |
| PostgreSQL | 16 | Primary database |
| Tailwind CSS | 3.4 | Styling |
| NextAuth.js | 5.0-beta | Auth utilities |

### Database Schema

Four main Prisma models (in `/prisma/schema.prisma`):

- **Banner** — Homepage banners with title, image, link, and order
- **News** — News articles with title, description, date, image, and order
- **Video** — Videos by category, label, and source with order
- **Contact** — Contact info organized by tabs (unit, name, internal/external numbers)

All support `orderIndex` field for reordering via `/reorder` endpoints.

## Development Patterns

### Database Access

```typescript
import { getDb, getNews, getBanners, ... } from '@/lib/db';

// Helper functions exist for common queries
const news = await getNews();

// Or use getDb() for Prisma client access
const db = getDb();
const contact = await db.contact.findUnique({ where: { id: 1 } });
```

### API Routes

Follow Next.js app router conventions in `/app/api/`:

```typescript
import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';

export async function GET() {
  // Fetch & return data
  return NextResponse.json(data);
}

export async function POST(req: NextRequest) {
  const { field1, field2 } = await req.json();
  // Validate, create, return result
  return NextResponse.json({ success: true, data: result });
}
```

**Reordering pattern** — Updates `orderIndex` field:

```typescript
// PUT /api/{resource}/reorder
export async function PUT(req: NextRequest) {
  const { order } = await req.json(); // Array of { id, orderIndex }
  // Update all items in sequence
}
```

### Admin Authentication

- `app/admin/(protected)/layout.tsx` guards every admin page. It reads the
  `portal_sso_session` cookie, requires the email to be on the admin allowlist
  (`SSO_ADMIN_EMAILS`, falling back to `ADMIN_EMAIL` / `SMTP_FROM` / `SMTP_USER`),
  and otherwise redirects to `/login?returnTo=/admin`.
- Primary path: `/login` → `/api/auth/request-code` → `/api/auth/verify-code`.
  A valid email outside the allowlist sees an access-denied screen, not a loop.
- Fallback path: `/admin/login` → `/api/login` (ADMIN_USERNAME / ADMIN_PASSWORD).
  It sets both the legacy `adminName` cookie and a portal session for `ADMIN_EMAIL`.
- `lib/mail.ts` bounds every SMTP attempt (`SMTP_TIMEOUT_MS`) and falls back from
  port 25 to 587 to the `SMTP_SSL_HOST` endpoint on 465. `pnpm smtp:test`
  reproduces the exact send path outside the UI.
- Note: `app/admin/middleware.ts` was inert (Next.js only loads root
  `middleware.ts`); server-side enforcement now lives in the layout.

### Components & UI

- Use [Tailwind CSS](https://tailwindcss.com/) for styling (configured in `tailwind.config.ts`)
- Form inputs use `@tailwindcss/forms` plugin
- Icons from `@heroicons/react`
- Drag-and-drop for reordering via `react-beautiful-dnd`
- Right-to-left (RTL) context: strings contain Persian/Farsi, watch text direction

## Key Conventions

### TypeScript
- **Strict mode enabled** — all code must be properly typed
- Import types explicitly: `import type { MyType } from '@/types'`
- Use `satisfies` operator where helpful for type inference

### API Error Handling
```typescript
try {
  // operation
  return NextResponse.json({ success: true, data: result });
} catch (err) {
  console.error('Failed to ...:', err);
  return NextResponse.json({ error: 'Failed to ...' }, { status: 500 });
}
```

### Environment Variables
All required `.env` variables documented in [README.md](README.md):
- `DATABASE_URL` — PostgreSQL connection
- `NEXT_PUBLIC_PORTAL_URL` — Frontend origin
- `SSO_*` — SSO configuration (issuer, secret, allowed domains, clients)
- `SMTP_*` — Email configuration (optional in dev; `/api/auth/request-code` returns code in response)

### Reordering Features
- All reorderable resources (banners, news, videos) have `orderIndex` field
- Use drag-and-drop UI with `react-beautiful-dnd`
- API endpoint: `PUT /api/{resource}/reorder` accepts array of `{ id, orderIndex }`

## Common Tasks

### Adding a New Content Type
1. Add Prisma model to `/prisma/schema.prisma`
2. Run `npx prisma migrate dev --name add_{resource}`
3. Create `/app/api/{resource}/route.ts` with GET/POST/PUT/DELETE
4. Create `/app/api/{resource}/reorder/route.ts` for ordering (if needed)
5. Add helper in `/lib/db.ts` if frequently queried
6. Create admin page at `/app/admin/{resource}/page.tsx`

### Debugging
- Dev server logs in terminal show API errors
- Prisma Studio: `npx prisma studio` (opens browser UI for database)
- Check browser DevTools network tab for API failures
- Admin access issues → check the `portal_sso_session` cookie and that the email is in `SSO_ADMIN_EMAILS`
- Email sending issues → run `pnpm smtp:test` and read the server log line from `lib/mail.ts`

### Production Deployment
- Docker setup provided: `Dockerfile` + `docker-compose.yml`
- Environment variables injected at runtime (see `docker-compose.yml` for all vars)
- Database runs in separate PostgreSQL container with health checks
- App uses `next/standalone` output for minimal image size

## Common Pitfalls

1. **Prisma Client not generated** — Run `npx prisma generate` if types are missing
2. **Database not running** — Dev requires PostgreSQL; use Docker Compose: `docker-compose up -d postgres`
3. **Admin auth issues** — Ensure a portal session exists and the email is allowlisted; the password route additionally sets `adminName`
4. **pnpm vs npm** — Project requires `pnpm` (configured in package.json); don't use npm
5. **Environment variables** — Copy `.env.example` to `.env.local` with actual values
6. **Turkish/Farsi text** — App supports RTL; be mindful of text direction in UI

## Cameras Subsystem (`/cameras`)

- **Models** — `Camera`, `Nvr`, `CameraNvr` (many-to-many with per-NVR `channel`), `IpAddress` (free-IP pool) and `CameraStatus` enum in `prisma/schema.prisma`; migration `20261216120000_add_cameras`.
- **Auth** — `lib/camera-auth.ts`: page layout requires the `portal_sso_session` cookie (set by both internal password login and central email-code login). API routes accept either that cookie or a central SSO Bearer token (`Authorization: Bearer <access_token>` from `/api/sso/token` with audience `cameras`). The email must be in `CAMERA_ALLOWED_EMAILS` (falls back to the admin allowlist). Default SSO clients include a `cameras` client (`SSO_CLIENT_SECRET_CAMERAS`).
- **APIs** — `/api/cameras` (list + global stats + create), `/api/cameras/[id]` (read/update/delete), `/api/cameras/free-ips`, `/api/cameras/import` (.xlsx upload), `/api/camera-images/[filename]` (serves uploaded images), `/api/ip-addresses` (pool read/add/remove), `/api/nvrs` (CRUD).
- **Images** — saved as `public/cameras/<MAC-with-dashes>.<ext>`; DB stores `/api/camera-images/<filename>`. Runtime files in `public/` are served through the auth-checked API route, not Next static serving.
- **Excel import** — `lib/xlsx-reader.ts` parses `.xlsx` without dependencies; `lib/camera-import.ts` maps the Camera-Book columns. All device rows are stored with their `Device type`; rows with `Device type = Camera` are cameras, while other rows (NVR, Router, ...) are related non-camera devices. `getCameraList` defaults to `deviceType = Camera`; pass `?deviceType=all` or a specific type to include others. CLI: `pnpm cameras:import [path.xlsx]` (defaults to `scripts/data/Camera-Book2.xlsx`); the same import is available from the UI.
- **Printable report** — `app/cameras/report/page.tsx` renders a print-optimized (A4 landscape) report of cameras/devices with IP, MAC, status, NVR, channel, region, brand, megapixel and notes; it accepts the same query filters (`q`, `nvr`, `region`, `status`, `deviceType`) and is linked from the cameras toolbar («گزارش چاپی»).
- **Setup** — after pulling: `npx prisma generate`, `npx prisma migrate deploy`, then `pnpm cameras:import`.

## External References

- [Next.js Documentation](https://nextjs.org/docs)
- [Prisma Docs](https://www.prisma.io/docs/)
- [Tailwind CSS](https://tailwindcss.com/docs)
- [React Beautiful DnD](https://github.com/atlassian/react-beautiful-dnd)
- [Migration Guide](MIGRATION_GUIDE.md) — YAML to PostgreSQL migration details
