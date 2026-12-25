# QuickSlot Candidate & Interview Booking Read APIs — Postman Guide

## 1. Import into Postman
1. Open Postman and click **Import**.
2. Select [`postman/QuickSlot_Candidate_Bookings_API.postman_collection.json`](./postman/QuickSlot_Candidate_Bookings_API.postman_collection.json).
3. Ensure your backend server is running (`npm run dev:server`, default `http://localhost:5000`).

## 2. Authentication (Required)
All `/api/candidates/*` and `/api/bookings/*` endpoints are protected by owner authentication (`requireOwner`).
1. Run **Auth → Owner Login** (`POST {{baseUrl}}/api/auth/login`) with your `ADMIN_EMAIL` and `ADMIN_PASSWORD` from `.env`.
2. Postman automatically stores the `trainify_owner_session` HTTP-only cookie for subsequent requests.
3. Alternatively, you can pass `Authorization: Bearer <jwt>` if you extract the cookie value.

## 3. Endpoints & Testing Checklist

| # | Endpoint | Query / Path Params | Purpose |
|---|----------|---------------------|---------|
| 1 | `GET /api/candidates` | `?page=1&limit=20` | Paginated list of candidates |
| 2 | `GET /api/candidates/:id` | `:id` = Candidate ID | Full candidate profile + booking history |
| 3 | `GET /api/bookings` | Optional `?page=1&limit=20` | All interview bookings |
| 4 | `GET /api/bookings/by-date` | `?date=YYYY-MM-DD` | Bookings on a specific date |
| 5 | `GET /api/bookings/by-date-time` | `?date=YYYY-MM-DD&startTime=HH:mm&endTime=HH:mm` | Overlapping bookings in 24-hour time range |
| 6 | `GET /api/bookings/date-range` | `?from=YYYY-MM-DD&to=YYYY-MM-DD` | Bookings within inclusive date range |
| 7 | `GET /api/candidates/:id/bookings` | `:id` = Candidate ID | All interview bookings for a candidate |

## 4. Validation & Error Cases to Test
- **Unauthorized (`401`)**: Clear cookies in Postman and call `GET /api/candidates` or `GET /api/bookings`.
- **Invalid Candidate ID (`404`)**: `GET /api/candidates/nonexistent-id` or `GET /api/candidates/nonexistent-id/bookings`.
- **Invalid Pagination (`400`)**: `GET /api/candidates?page=0&limit=200`.
- **Invalid Date Format (`400`)**: `GET /api/bookings/by-date?date=2026-02-30` or `date=25-12-2026`.
- **Invalid Time Format / Range (`400`)**: `GET /api/bookings/by-date-time?date=2026-12-25&startTime=14:00&endTime=10:00` or `startTime=25:00`.
- **Interval Overlap**: If a booking is `10:00–10:30` and you query `startTime=10:15&endTime=11:00`, it is included because `bookingStart (10:00) < requestedEnd (11:00)` AND `bookingEnd (10:30) > requestedStart (10:15)`.
