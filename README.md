# MEXICANA — More Than Friends

The official digital friendship archive of **MEXICANA**, built with **Next.js App Router**, **MongoDB Atlas**, and **Cloudinary**.

---

## Architecture Overview

- **Framework**: Next.js 16 (App Router + Route Handlers + Edge Middleware)
- **Frontend**: React 19, TypeScript, Tailwind CSS 4, Motion, Lucide React
- **Database**: MongoDB Atlas (`mexicana_db` via Mongoose) with `posts` and `settings` collections
- **Media Storage**: Cloudinary (direct browser-to-Cloudinary signed uploads, `f_auto,q_auto` responsive delivery, and server-verified deletion)
- **Authentication**: Single-administrator environment-based auth (`ADMIN_EMAIL`, `ADMIN_PASSWORD_HASH` via bcrypt, HS256 JWT in HTTP-only cookies, MongoDB-backed persistent login rate limiting)
- **Deployment Target**: Vercel (serverless-compatible, no separate backend server, no local filesystem media storage)

---

## Local Setup

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env` and fill in your server-side values:

```bash
cp .env.example .env
```

Required environment variables:

| Variable | Purpose |
|---|---|
| `MONGODB_URI` | MongoDB Atlas connection string targeting `mexicana_db` |
| `ADMIN_EMAIL` | Single authorized administrator email |
| `ADMIN_PASSWORD_HASH` | Bcrypt password hash (escape `$` as `\$` for Next.js `.env` loading) |
| `JWT_SECRET` | Random secret (>= 32 chars; 64-byte hex recommended) |
| `JWT_EXPIRES_IN` | Session duration (default: `7d`) |
| `CLOUDINARY_CLOUD_NAME` | Cloudinary cloud name |
| `CLOUDINARY_API_KEY` | Cloudinary API key |
| `CLOUDINARY_API_SECRET` | Cloudinary API secret (server-side only) |
| `CLOUDINARY_UPLOAD_PRESET` | Optional signed upload preset |
| `MEDIA_MAX_IMAGE_BYTES` | Max image size in bytes (default: `10485760`) |
| `MEDIA_MAX_VIDEO_BYTES` | Max video size in bytes (default: `52428800`) |
| `MEDIA_MAX_FILES_PER_POST` | Max media items per post (default: `10`) |
| `APP_URL` | Optional canonical/origin URL for CORS/origin checks |

### 3. Generate Admin Credentials
Run the interactive credential generator (masks password input and never logs to shell history):
```bash
npm run auth:generate-credentials
```
Copy the generated `ADMIN_EMAIL`, `ADMIN_PASSWORD_HASH`, `JWT_SECRET`, and `JWT_EXPIRES_IN` lines into `.env`.

### 4. Initialize MongoDB Collections & Indexes
Ensure your IP is whitelisted in **MongoDB Atlas → Network Access**, then run:
```bash
npm run db:init
```

### 5. Run Development / Production Server
```bash
# Development
npm run dev

# Production
npm run build
npm run start
```

---

## Verification Commands
```bash
npm run lint          # TypeScript type-checking (tsc --noEmit)
npx eslint .          # ESLint
npm run build         # Production Next.js build
```
