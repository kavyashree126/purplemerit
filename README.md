# Creators.app (MERN + TypeScript)

## Run locally
1. Install Node.js 20.6 or newer.
2. Create a free MongoDB Atlas cluster, add a database user, allow your IP under Network Access, and copy the connection string.
3. Copy server/.env.example to server/.env. Set MONGO_URI (the Atlas string) and JWT_SECRET (long random text).
4. Terminal 1: cd server && npm install && npm run dev
5. Terminal 2: cd client && npm install && npm run dev
6. Open http://localhost:5173

## Push to GitHub
Create an empty repository on github.com, then in this folder:

    git init
    git add .
    git commit -m "Login flow"
    git branch -M main
    git remote add origin https://github.com/YOUR_NAME/YOUR_REPO.git
    git push -u origin main

## Deploy on Render
1. New > Web Service > connect the repository.
2. Build command: npm run build
3. Start command: npm start
4. Environment variables: MONGO_URI, JWT_SECRET
5. In Atlas Network Access, allow 0.0.0.0/0 (keep a strong database password).

## Not built yet
Booking modals, side panel, unavailable days, copy hours, unsaved-changes and notification screens, real SMS (demo code is 123456), real password reset emails, photo upload and crop, creator website preview, Google/Apple sign-in.
