# QuickSlot — Complete Google Calendar & Deployment Guide

This step-by-step guide walks you through configuring **Neon PostgreSQL**, **Google Cloud OAuth 2.0 + Google Calendar API**, **SMTP Email Notifications**, and deploying both the **Backend (Render Web Service)** and **Frontend (Render Static Site)**.

---

## Step 1: Set Up Neon PostgreSQL Database

1. Go to [https://neon.tech](https://neon.tech) and sign in (or create a free account).
2. Click **New Project**:
   - **Project name**: `quickslot`
   - **Region**: Choose the region closest to your users (e.g., `Asia Pacific (Singapore)` for India).
3. On the project dashboard, click **Connection Details**.
4. Toggle **Pooled connection** ON and copy the connection string.
5. Make sure `&pgbouncer=true` is appended to the URL (required for Prisma with Neon's connection pooler):
   ```env
   DATABASE_URL="postgresql://neondb_owner:YOUR_PASSWORD@ep-xxxx-pooler.ap-southeast-1.aws.neon.tech/neondb?sslmode=require&pgbouncer=true"
   ```

---

## Step 2: Deploy the Backend on Render (Web Service)

> Deploy the backend first so you have your live backend URL (`https://quickslot-api.onrender.com`) for Google OAuth Redirect URIs.

1. Go to [https://dashboard.render.com](https://dashboard.render.com) and click **New + → Web Service**.
2. Connect your GitHub repository: `Gouravchauhan1211-coder/QuickSlot`.
3. Configure the service:
   - **Name**: `quickslot-api`
   - **Root Directory**: `server`
   - **Runtime**: `Node`
   - **Build Command**:
     ```bash
     npm install && npx prisma generate && npx prisma db push && npm run build
     ```
   - **Start Command**:
     ```bash
     npm start
     ```
4. Add the following **Environment Variables** in Render (you will fill `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in Step 4):
   - `DATABASE_URL` = *(your Neon pooled URL from Step 1)*
   - `PORT` = `5000`
   - `FRONTEND_URL` = `https://quickslot.onrender.com` *(or your Render Static Site URL from Step 3)*
   - `JWT_SECRET` = *(generate a 32+ character random string)*
   - `ENCRYPTION_KEY` = *(generate 64 hex characters using `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`) *
   - `ADMIN_EMAIL` = `your-admin-email@example.com`
   - `ADMIN_PASSWORD` = *(strong password for `/admin` login)*
   - `ADMIN_NAME` = `QuickSlot Team`
   - `GOOGLE_REDIRECT_URI` = `https://quickslot-api.onrender.com/api/google/callback` *(replace with your actual Render Web Service URL)*
5. Click **Create Web Service** and wait for the deploy to finish.

---

## Step 3: Deploy the Frontend on Render (Static Site)

1. In Render Dashboard, click **New + → Static Site**.
2. Select your GitHub repository: `Gouravchauhan1211-coder/QuickSlot`.
3. Configure the static site:
   - **Name**: `quickslot`
   - **Root Directory**: `client`
   - **Build Command**:
     ```bash
     npm install && npm run build
     ```
   - **Publish Directory**: `dist`
4. Add **Environment Variable**:
   - `VITE_API_URL` = `https://quickslot-api.onrender.com` *(your Render Web Service URL from Step 2, with NO trailing slash)*
5. Click **Create Static Site**.
6. **CRITICAL — Add SPA Rewrite Rule**:
   - Open your Static Site in Render → **Redirects/Rewrites**.
   - Click **Add Rule**:
     - **Source**: `/*`
     - **Destination**: `/index.html`
     - **Action**: `Rewrite`
   - Save changes. *(Without this rule, refreshing `/student` or `/admin` will return a 404.)*
7. Go back to your **Backend Web Service (`quickslot-api`) → Environment** and make sure `FRONTEND_URL` matches your exact Static Site URL (e.g., `https://quickslot.onrender.com`).

---

## Step 4: Configure Google Cloud Console (OAuth 2.0 & Calendar API)

### 4.1 Create Project & Enable Google Calendar API
1. Go to [Google Cloud Console](https://console.cloud.google.com/).
2. Click the project dropdown at the top → **New Project** → name it `QuickSlot` → **Create**.
3. Select the `QuickSlot` project.
4. In the left sidebar, go to **APIs & Services → Library**.
5. Search for **Google Calendar API**, click it, and click **Enable**.

### 4.2 Configure OAuth Consent Screen
1. Go to **APIs & Services → OAuth consent screen**.
2. Choose **External** (unless using a Google Workspace internal org) and click **Create**.
3. Fill in:
   - **App name**: `QuickSlot`
   - **User support email**: your Gmail
   - **Developer contact information**: your Gmail
4. Click **Save and Continue**.
5. On the **Scopes** step, click **Add or Remove Scopes** and add:
   - `https://www.googleapis.com/auth/calendar`
   - `https://www.googleapis.com/auth/calendar.events`
   - `https://www.googleapis.com/auth/userinfo.email`
6. Click **Save and Continue**.
7. **IMPORTANT (Test Users)**:
   - While Publishing Status is **Testing**, Google only allows listed test accounts to connect.
   - Click **+ Add Users** and add the **main interviewer's Gmail address** (the calendar owner).
   - Click **Save and Continue**.

### 4.3 Create OAuth 2.0 Client ID
1. Go to **APIs & Services → Credentials**.
2. Click **+ Create Credentials → OAuth client ID**.
3. **Application type**: `Web application`.
4. **Name**: `QuickSlot Web Client`.
5. Under **Authorized redirect URIs**, add BOTH:
   - Local development:
     ```text
     http://localhost:5000/api/google/callback
     ```
   - Production (Render Backend):
     ```text
     https://quickslot-api.onrender.com/api/google/callback
     ```
6. Click **Create**.
7. Copy the **Client ID** and **Client Secret**.

### 4.4 Add Google Credentials to Render & Local `.env`
1. In Render → **quickslot-api → Environment**, add:
   - `GOOGLE_CLIENT_ID` = *(your Client ID)*
   - `GOOGLE_CLIENT_SECRET` = *(your Client Secret)*
   - `GOOGLE_REDIRECT_URI` = `https://quickslot-api.onrender.com/api/google/callback`
2. Save changes (Render will automatically redeploy the backend).
3. For local development, add the same `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` to `.env` and `server/.env` with `GOOGLE_REDIRECT_URI="http://localhost:5000/api/google/callback"`.

---

## Step 5: Optional — Enable Email Notifications (Gmail SMTP)

If you want students to receive confirmation, reschedule, and cancellation emails:

1. Enable **2-Step Verification** on your Google Account.
2. Go to [Google App Passwords](https://myaccount.google.com/apppasswords).
3. Create an App Password named `QuickSlot` and copy the 16-character password.
4. Add these environment variables to Render (`quickslot-api`) and your local `.env`:
   ```env
   SMTP_HOST="smtp.gmail.com"
   SMTP_PORT="587"
   SMTP_SECURE="false"
   SMTP_USER="your-email@gmail.com"
   SMTP_PASS="your-16-char-app-password"
   EMAIL_FROM="QuickSlot <your-email@gmail.com>"
   ```

---

## Step 6: Connect Google Calendar & Verify Live Flow

1. Open your live Owner Portal: `https://quickslot.onrender.com/admin`
2. Sign in with `ADMIN_EMAIL` and `ADMIN_PASSWORD`.
3. Click **Connect Google Calendar**.
4. Sign in with the interviewer's Google account (must be in **Test Users** if the OAuth app is in Testing mode) and click **Allow**.
5. You will be redirected back to `/admin` showing **Connected as your-email@gmail.com**.
6. Configure your **Working Days**, **Daily Start/End Time**, and **Default Duration**, then click **Save Availability**.
7. Open the public student link: `https://quickslot.onrender.com/student`
8. Test booking a slot:
   - Confirm the slot immediately appears on your Google Calendar as `Interview - <Candidate Name>`.
   - Confirm the booked slot disappears from `/student` availability for other candidates.
   - Test **Sync Calendar Now**, **Reschedule**, and **Cancel** in `/admin` to verify two-way Google Calendar updates.
