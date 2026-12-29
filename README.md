# Workout (`workout.whapplez.com`)

Editorial Swiss Riso workout calendar & offline-first logger PWA.

- **Signed out**: Shows a calm project explainer + interactive fake-data demo + **Admin Sign In** (redirects to `auth.whapplez.com`).
- **Signed in**: Unlocks offline-first IndexedDB storage synced with `whapplez-api` (`api.whapplez.com`).

## Local Development

```bash
cp .env.example .env
npm install
npm run dev
```

Open `http://localhost:5173`. It works immediately in interactive demo mode — and connects to `whapplez-api` whenever `http://localhost:8000` is running.

## Deploy to Cloudflare Pages

1. Connect this private GitHub repo in **Cloudflare Pages**.
2. Build settings:
   - **Build command:** `npm run build`
   - **Output directory:** `dist`
3. Environment variables:
   - `VITE_API_URL=https://api.whapplez.com`
   - `VITE_AUTH_URL=https://auth.whapplez.com`
4. Attach custom domain: `workout.whapplez.com`.

## Install on iPhone

Open `https://workout.whapplez.com` in Safari → **Share → Add to Home Screen → Add**.
