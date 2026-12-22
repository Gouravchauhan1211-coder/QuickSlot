# QuickSlot — Google Calendar Interview Booking Portal

A clean, production-ready interview scheduling portal built with **React + Vite + TypeScript + Tailwind CSS**, **Node.js + Express.js**, **Prisma ORM**, **Neon PostgreSQL**, and the **Official Google Calendar API**.

- **No Supabase, No Firebase**
- **No candidate login or registration required**
- **No Google Meet or video conferencing links generated**
- **Atomic slot locking** (`Serializable` PostgreSQL transactions + unique `activeSlotKey` constraint + immediate Google Calendar FreeBusy recheck)

---

## Architecture

- `client/` — React + Vite + TypeScript + Tailwind CSS + Lucide React (Render Static Site)
  - `/student` (and `/`, `/book`) — Public candidate booking portal with Green (Available), Blue (Selected), Red (Fully Booked), and Grey (Unavailable) indicators
  - `/confirmation/:bookingCode` — Booking confirmation screen
  - `/admin` — Protected owner controls (Google Calendar OAuth connect/disconnect, availability settings, blocked dates, booking management)
- `server/` — Node.js + Express.js + Prisma ORM + Google Calendar API (Render Web Service)

---

## Local Setup

1. Install dependencies:
   ```bash
   npm --prefix server install
   npm --prefix client install
   ```
2. Configure `.env` from `.env.example` with your Neon `DATABASE_URL` and Google OAuth credentials.
3. Push the Prisma schema:
   ```bash
   npm run db:generate
   npm run db:push
   ```
4. Start both servers:
   ```bash
   npm run dev:server
   npm run dev:client
   ```
   - Frontend: `http://localhost:5173/student`
   - Backend API: `http://localhost:5000`
   - Owner Controls: `http://localhost:5173/admin`

---

## Google Cloud Console Setup

1. Enable **Google Calendar API** in Google Cloud Console.
2. Configure OAuth Consent Screen with scopes:
   - `https://www.googleapis.com/auth/calendar`
   - `https://www.googleapis.com/auth/calendar.events`
   - `https://www.googleapis.com/auth/userinfo.email`
3. Create **OAuth 2.0 Client ID (Web application)** with Authorized Redirect URI:
   - Local: `http://localhost:5000/api/google/callback`
   - Production (Render): `https://<your-backend>.onrender.com/api/google/callback`
4. Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in `.env`.

---

## Deployment on Render + Neon

- **Neon PostgreSQL**: Create a Neon project and copy the pooled `DATABASE_URL`.
- **Render Web Service (`server/`)**:
  - Build command: `npm install && npx prisma generate && npx prisma db push && npm run build`
  - Start command: `npm start`
- **Render Static Site (`client/`)**:
  - Build command: `npm install && npm run build`
  - Publish directory: `dist`
  - Add rewrite rule `/* -> /index.html` for React Router SPA routes.
  - Set `VITE_API_URL` to your Render Web Service URL.
