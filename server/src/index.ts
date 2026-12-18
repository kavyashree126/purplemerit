import express, { Request, Response } from "express";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import path from "path";

const { MONGO_URI, JWT_SECRET, PORT = "4000" } = process.env;
if (!MONGO_URI || !JWT_SECRET) throw new Error("Set MONGO_URI and JWT_SECRET");

const User = mongoose.model("User", new mongoose.Schema({
  email: { type: String, required: true, unique: true },
  passwordHash: { type: String, required: true },
  firstName: String,
  lastName: String,
  username: { type: String, unique: true, sparse: true },
  availability: [{ _id: false, name: String, on: Boolean, slots: [String] }],
  pricing: {
    video: { type: Number, default: 1500 },
    audio: { type: Number, default: 800 },
  },
}));

const app = express();
app.use(express.json());

type Handler = (req: Request, res: Response) => Promise<unknown>;
const safe = (fn: Handler) => (req: Request, res: Response) =>
  fn(req, res).catch((e) => {
    if (e?.code === 11000) return res.status(409).json({ error: "That value is already taken" });
    console.error(e);
    res.status(500).json({ error: "Something went wrong. Try again." });
  });
const emailOf = (v: unknown) => String(v ?? "").trim().toLowerCase();

app.post("/api/check", safe(async (req, res) => {
  res.json({ exists: !!(await User.exists({ email: emailOf(req.body.email) })) });
}));

app.post("/api/auth", safe(async (req, res) => {
  const email = emailOf(req.body.email);
  const password = String(req.body.password ?? "");
  let user = await User.findOne({ email });
  if (user) {
    if (!(await bcrypt.compare(password, user.passwordHash)))
      return res.status(401).json({ error: "Incorrect password. Please try again." });
  } else {
    if (!/^\S+@\S+\.\S+$/.test(email) || password.length < 8)
      return res.status(400).json({ error: "Use a valid email and at least 8 characters." });
    user = await User.create({ email, passwordHash: await bcrypt.hash(password, 10) });
  }
  res.json({ token: jwt.sign({ id: user.id }, JWT_SECRET, { expiresIn: "7d" }), username: user.username });
}));

// Demo only: no SMS is sent and the code is always 123456.
app.post("/api/otp", safe(async (req, res) => {
  if (req.body.code !== "123456") return res.status(401).json({ error: "The code doesn't match. Try again." });
  const email = "phone:" + String(req.body.phone).replace(/\D/g, "");
  const user = (await User.findOne({ email })) ?? (await User.create({ email, passwordHash: await bcrypt.hash(Math.random().toString(36), 10) }));
  res.json({ token: jwt.sign({ id: user.id }, JWT_SECRET, { expiresIn: "7d" }), username: user.username });
}));

app.put("/api/profile", safe(async (req, res) => {
  let id: string;
  try {
    id = (jwt.verify((req.headers.authorization ?? "").slice(7), JWT_SECRET) as { id: string }).id;
  } catch {
    return res.status(401).json({ error: "Please sign in again." });
  }
  const { firstName, lastName, username } = req.body;
  const name = emailOf(username);
  if (!name) return res.status(400).json({ error: "Choose a username." });
  if (await User.exists({ username: name, _id: { $ne: id } }))
    return res.status(409).json({ error: "This username is already taken." });
  await User.findByIdAndUpdate(id, { firstName: String(firstName), lastName: String(lastName), username: name });
  res.json({ username: name });
}));

const userId = (req: Request): string | null => {
  try { return (jwt.verify((req.headers.authorization ?? "").slice(7), JWT_SECRET) as { id: string }).id; }
  catch { return null; }
};
app.get("/api/availability", safe(async (req, res) => {
  const id = userId(req);
  if (!id) return res.status(401).json({ error: "Please sign in again." });
  const user = await User.findById(id).select("availability pricing");
  res.json({ days: user?.availability ?? [], pricing: user?.pricing ?? { video: 1500, audio: 800 } });
}));
app.put("/api/availability", safe(async (req, res) => {
  const id = userId(req);
  if (!id) return res.status(401).json({ error: "Please sign in again." });
  const days = req.body.days;
  if (!Array.isArray(days) || days.length > 7 || days.some((day) =>
    typeof day?.name !== "string" || typeof day.on !== "boolean" ||
    !Array.isArray(day.slots) || day.slots.some((slot: unknown) => typeof slot !== "string")
  ))
    return res.status(400).json({ error: "Availability must include up to seven days." });
  const update: { availability: typeof days; pricing?: { video: number; audio: number } } = {
    availability: days,
  };
  if (req.body.pricing !== undefined) {
    if (typeof req.body.pricing !== "object" || req.body.pricing === null)
      return res.status(400).json({ error: "Call prices must be zero or more." });
    const video = Number(req.body.pricing.video);
    const audio = Number(req.body.pricing.audio);
    if (!Number.isFinite(video) || video < 0 || !Number.isFinite(audio) || audio < 0)
      return res.status(400).json({ error: "Call prices must be zero or more." });
    update.pricing = { video, audio };
  }
  await User.findByIdAndUpdate(id, update);
  res.json({ ok: true });
}));

const dist = path.join(__dirname, "../../client/dist");
app.use(express.static(dist));
app.get("*", (_req, res) => res.sendFile(path.join(dist, "index.html")));

mongoose.connect(MONGO_URI).then(() => app.listen(Number(PORT), () => console.log("Running on " + PORT)));
