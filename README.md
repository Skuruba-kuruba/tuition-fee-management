# The Ledger — Tuition Fee Management

A fee tracking app for tuition centers. Admin manages students and payments; students view their fee status via a shared link (no login required).

## Run locally

```bash
cd backend
npm install
node server.js
```

API runs at `http://localhost:4000`. Then open `frontend/index.html` in your browser (or use Live Server in VS Code).

Comes pre-seeded with 3 sample students so you can try it immediately.

## Features

**Admin view**
- Add a student — Student ID (e.g. `STU0001`) is generated automatically
- Edit student details, delete a student
- Record a payment — paid amount and pending balance update automatically
- View full payment history per student
- Search by name or Student ID
- Filter by Fully paid / Pending / Overdue
- Dashboard strip: total students, collected, pending, collection rate %, overdue count

**Student view**
- Pick a student from the dropdown (simulates each student having their own shared link)
- See total fee, amount paid, pending balance, and a progress bar
- Full payment history with dates and notes

## API reference

| Method | Path | Description |
|---|---|---|
| POST | `/api/students` | Create student — auto-generates Student ID |
| GET | `/api/students?search=&status=` | List/search/filter students |
| GET | `/api/students/:id` | Get one student |
| PUT | `/api/students/:id` | Edit student details |
| DELETE | `/api/students/:id` | Delete student |
| POST | `/api/students/:id/payments` | Record a payment (blocks overpayment) |
| GET | `/api/students/:id/payments` | Payment history |
| GET | `/api/dashboard` | Aggregate stats |

## Status logic
- **paid** — pending balance is 0
- **overdue** — balance > 0 and due date has passed
- **pending** — balance > 0, not yet overdue

## Deploy for a public link
Push `backend/` to GitHub → deploy on Render.com (`npm install` / `node server.js`) → update the `API_BASE` at the top of `index.html`'s script to your Render URL → host `index.html` on Netlify Drop.
