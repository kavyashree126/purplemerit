## Run locally
1. Install Node.js 20.6 or newer.
2. Create a free MongoDB Atlas cluster, add a database user, allow your IP under Network Access, and copy the connection string.
3. Copy server/.env.example to server/.env. Set MONGO_URI (the Atlas string) and JWT_SECRET (long random text).
4. Terminal 1: cd server && npm install && npm run dev
5. Terminal 2: cd client && npm install && npm run dev
6. Open http://localhost:5173