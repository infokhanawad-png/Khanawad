# Khanawal — Homely Meals Near You

Full-stack web application built with **Next.js (App Router) + Tailwind CSS** and **Node.js + Express + Prisma (SQLite)**, preserving the exact Khanawal HTML UI and implementing the full customer, vendor, and admin roadmap.

## Structure
- `backend/` — Node.js + Express REST API + Prisma ORM (`prisma/schema.prisma`, `prisma/seed.js`)
- `frontend/` — Next.js + Tailwind CSS UI (`/`, `/vendor`, `/admin`)

## Run Locally

1. **Start Backend (Port 4000):**
```bash
cd backend
npm run dev
```

2. **Start Frontend (Port 3000):**
```bash
cd frontend
npm run dev
```

3. **Reset / Re-seed Database (optional):**
```bash
cd backend
npm run db:push
npm run db:seed
```
