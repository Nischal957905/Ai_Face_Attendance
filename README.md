# ai-face-attendance

Browser-only **AI Face Attendance** demo for portfolio use.

Enroll students with a webcam, match faces in the browser, and keep a temporary daily attendance log in `localStorage`. No backend required.

**Live demo:** [https://ai-face-attendance-two.vercel.app](https://ai-face-attendance-two.vercel.app)

## Features

- Webcam capture with face oval guide
- Face detection + descriptors via `@vladmandic/face-api`
- Enroll / recognize / mark attendance
- Unknown-face rejection below match threshold
- Temporary local roster + attendance backup
- Responsive dark UI (Mark · Enroll · Records)

## Tech stack

- React + Vite
- `@vladmandic/face-api` (browser face models)
- `localStorage` for temporary data
- Deployed on Vercel

## Quick start

```bash
npm install
npm run dev
```

Open [http://localhost:5173](http://localhost:5173) and allow camera access.

### Demo flow

1. Go to **Enroll**
2. Add a student (code + name)
3. Capture **3+** face samples
4. Switch to **Mark** and check in
5. Confirm the entry under **Records**

## Scripts

```bash
npm run dev       # local development
npm run build     # production build
npm run preview   # preview production build
```

## Deploy

Already configured for Vercel (Vite → `dist`).

```bash
npm run build
npx vercel --prod
```

Camera access needs **HTTPS** (Vercel) or localhost.

## Notes

- Side-project demo, not a production attendance system
- Clearing browser site data resets roster and attendance
- Face models load from a CDN on first visit
