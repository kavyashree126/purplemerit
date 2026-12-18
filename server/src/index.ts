import express, { Request, Response } from "express";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import path from "path";
import { createHash, randomBytes } from "crypto";
import nodemailer from "nodemailer";

const { MONGO_URI, JWT_SECRET, PORT = "4000" } = process.env;
const APP_URL = process.env.APP_URL ?? "http://localhost:5173";
const { SMTP_HOST, SMTP_PORT = "587", SMTP_SECURE = "false", SMTP_USER, SMTP_PASSWORD, SMTP_FROM } = process.env;
if (!MONGO_URI || !JWT_SECRET) throw new Error("Set MONGO_URI and JWT_SECRET");

const User = mongoose.model("User", new mongoose.Schema({
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true },
  phone: { type: String, unique: true, sparse: true },
  firstName: { type: String, trim: true, maxlength: 60 },
  lastName: { type: String, trim: true, maxlength: 60 },
  username: { type: String, unique: true, sparse: true, lowercase: true, trim: true },
  availability: [{ _id: false, name: String, on: Boolean, slots: [String] }],
  pricing: {
    video: { type: Number, default: 1500 },
    audio: { type: Number, default: 800 },
  },
}, { timestamps: true }));

const PasswordResetToken = mongoose.model("PasswordResetToken", new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  tokenHash: { type: String, required: true, unique: true },
  expiresAt: { type: Date, required: true },
}, { timestamps: true }));
PasswordResetToken.schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const Booking = mongoose.model("Booking", new mongoose.Schema({
  creatorId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  name: { type: String, required: true, trim: true, maxlength: 100 },
  email: { type: String, required: true, trim: true, lowercase: true, maxlength: 254 },
  callType: { type: String, enum: ["video", "audio"], required: true },
  date: { type: String, required: true },
  time: { type: String, required: true, maxlength: 40 },
  message: { type: String, trim: true, maxlength: 1000, default: "" },
  price: { type: Number, required: true, min: 0 },
  status: { type: String, enum: ["pending", "accepted", "declined"], default: "pending" },
}, { timestamps: true }));

const app = express();
app.use(express.json({ limit: "20kb" }));

type Handler = (req: Request, res: Response) => Promise<unknown>;
class ApiError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

const safe = (fn: Handler) => (req: Request, res: Response) =>
  fn(req, res).catch((e) => {
    if (e instanceof ApiError) return res.status(e.status).json({ error: e.message });
    if (e?.code === 11000) return res.status(409).json({ error: "That email or username is already in use." });
    console.error(e);
    res.status(500).json({ error: "Something went wrong. Try again." });
  });

const emailOf = (value: unknown) => String(value ?? "").trim().toLowerCase();
const validEmail = (email: string) => /^\S+@\S+\.\S+$/.test(email) && email.length <= 254;
const phoneOf = (value: unknown) => String(value ?? "").trim().replace(/[()\s.-]/g, "");
const validPhone = (phone: string) => /^\+[1-9]\d{7,14}$/.test(phone);
const validName = (value: unknown) => typeof value === "string" && value.trim().length > 0 && value.trim().length <= 60;
const validUsername = (value: unknown) => typeof value === "string" && /^[a-zA-Z0-9_]{3,24}$/.test(value);
const tokenFor = (id: string) => jwt.sign({ id }, JWT_SECRET, { expiresIn: "7d" });
const resetMessage = "If an account exists for that email, a password reset link will be sent.";
const DEVELOPMENT_OTP = "123456";

const resetMailer = () => {
  if (!SMTP_HOST || !SMTP_FROM)
    throw new ApiError(503, "Password reset email is not configured. Please try again later.");
  if (Boolean(SMTP_USER) !== Boolean(SMTP_PASSWORD))
    throw new ApiError(503, "Password reset email is not configured correctly.");
  const port = Number(SMTP_PORT);
  if (!Number.isInteger(port) || port < 1 || port > 65535)
    throw new ApiError(503, "Password reset email is not configured correctly.");
  const auth = SMTP_USER || SMTP_PASSWORD ? { user: SMTP_USER ?? "", pass: SMTP_PASSWORD ?? "" } : undefined;
  return nodemailer.createTransport({ host: SMTP_HOST, port, secure: SMTP_SECURE === "true", ...(auth ? { auth } : {}) });
};

const userId = (req: Request): string | null => {
  const authorization = req.headers.authorization ?? "";
  if (!authorization.startsWith("Bearer ")) return null;
  try {
    const payload = jwt.verify(authorization.slice(7), JWT_SECRET);
    return typeof payload === "object" && typeof payload.id === "string" ? payload.id : null;
  } catch {
    return null;
  }
};

const requireUser = (req: Request, res: Response) => {
  const id = userId(req);
  if (!id) res.status(401).json({ error: "Please sign in again." });
  return id;
};

app.post("/api/auth/register", safe(async (req, res) => {
  const email = emailOf(req.body.email);
  const password = String(req.body.password ?? "");
  if (!validEmail(email) || password.length < 8 || password.length > 128)
    return res.status(400).json({ error: "Enter a valid email and a password between 8 and 128 characters." });
  if (await User.exists({ email })) return res.status(409).json({ error: "An account with this email already exists. Sign in instead." });
  const user = await User.create({ email, passwordHash: await bcrypt.hash(password, 10) });
  res.status(201).json({ token: tokenFor(user.id), profileComplete: false });
}));

app.post("/api/auth/login", safe(async (req, res) => {
  const email = emailOf(req.body.email);
  const password = String(req.body.password ?? "");
  const user = await User.findOne({ email });
  if (!user || !(await bcrypt.compare(password, user.passwordHash)))
    return res.status(401).json({ error: "Email or password is incorrect." });
  res.json({ token: tokenFor(user.id), profileComplete: Boolean(user.username) });
}));

app.post("/api/auth/otp/request", safe(async (req, res) => {
  if (process.env.NODE_ENV !== "development")
    return res.status(503).json({ error: "Phone verification is disabled outside development." });
  const phone = phoneOf(req.body.phone);
  if (!validPhone(phone)) return res.status(400).json({ error: "Enter a valid phone number with country code, such as +14155552671." });
  res.status(202).json({ ok: true, developmentCode: DEVELOPMENT_OTP });
}));

app.post("/api/auth/otp/verify", safe(async (req, res) => {
  if (process.env.NODE_ENV !== "development")
    return res.status(503).json({ error: "Phone verification is disabled outside development." });
  const phone = phoneOf(req.body.phone);
  const code = String(req.body.code ?? "").trim();
  if (!validPhone(phone) || !/^\d{6}$/.test(code))
    return res.status(400).json({ error: "Enter your phone number and the 6-digit verification code." });
  if (code !== DEVELOPMENT_OTP) return res.status(401).json({ error: "The code doesn't match. Try again." });
  let user = await User.findOne({ phone });
  if (!user) {
    const phoneEmail = `phone.${phone.replace(/\D/g, "")}@phone.creators.invalid`;
    const passwordHash = await bcrypt.hash(randomBytes(32).toString("hex"), 10);
    user = await User.create({ email: phoneEmail, phone, passwordHash });
  }
  res.json({ token: tokenFor(user.id), profileComplete: Boolean(user.username) });
}));

app.post("/api/auth/password-reset", safe(async (req, res) => {
  const email = emailOf(req.body.email);
  if (!validEmail(email)) return res.status(400).json({ error: "Enter a valid email address." });
  const mailer = resetMailer();
  const user = await User.findOne({ email, phone: { $exists: false } }).select("_id email");
  if (!user) return res.json({ ok: true, message: resetMessage });

  const recentRequest = await PasswordResetToken.exists({
    userId: user._id,
    createdAt: { $gt: new Date(Date.now() - 60_000) },
  });
  if (recentRequest) return res.json({ ok: true, message: resetMessage });

  const token = randomBytes(32).toString("hex");
  await PasswordResetToken.deleteMany({ userId: user._id });
  const reset = await PasswordResetToken.create({
    userId: user._id,
    tokenHash: createHash("sha256").update(token).digest("hex"),
    expiresAt: new Date(Date.now() + 30 * 60_000),
  });
  let resetUrl: URL;
  try {
    resetUrl = new URL("/reset-password", APP_URL);
    if (resetUrl.protocol !== "https:" && resetUrl.hostname !== "localhost")
      throw new Error("APP_URL must use HTTPS.");
    resetUrl.searchParams.set("token", token);
    const link = resetUrl.toString();
    const safeLink = link.replace(/[&<>"']/g, (character) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;",
    })[character] ?? character);
    await mailer.sendMail({
      from: SMTP_FROM,
      to: user.email,
      subject: "Reset your Creators.app password",
      text: `Use this link to reset your Creators.app password. It expires in 30 minutes: ${link}`,
      html: `<p>Use this link to reset your Creators.app password. It expires in 30 minutes.</p><p><a href="${safeLink}">Reset your password</a></p>`,
    });
  } catch {
    await PasswordResetToken.deleteOne({ _id: reset._id });
    throw new ApiError(502, "The reset email could not be sent. Please try again later.");
  }
  res.json({ ok: true, message: resetMessage });
}));

app.post("/api/auth/password-reset/confirm", safe(async (req, res) => {
  const token = String(req.body.token ?? "");
  const password = String(req.body.password ?? "");
  if (!/^[a-f0-9]{64}$/i.test(token) || password.length < 8 || password.length > 128)
    return res.status(400).json({ error: "Use a valid reset link and a password between 8 and 128 characters." });
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const reset = await PasswordResetToken.findOne({ tokenHash, expiresAt: { $gt: new Date() } });
  if (!reset) return res.status(400).json({ error: "This password reset link is invalid or has expired. Request a new one." });
  const user = await User.findById(reset.userId);
  if (!user) return res.status(400).json({ error: "This password reset link is invalid or has expired. Request a new one." });
  user.passwordHash = await bcrypt.hash(password, 10);
  await user.save();
  await PasswordResetToken.deleteMany({ userId: user._id });
  res.json({ ok: true });
}));

app.get("/api/me", safe(async (req, res) => {
  const id = requireUser(req, res);
  if (!id) return;
  const user = await User.findById(id).select("email firstName lastName username pricing");
  if (!user) return res.status(401).json({ error: "Please sign in again." });
  res.json({
    email: user.email,
    firstName: user.firstName ?? "",
    lastName: user.lastName ?? "",
    username: user.username ?? "",
    pricing: user.pricing,
  });
}));

app.put("/api/profile", safe(async (req, res) => {
  const id = requireUser(req, res);
  if (!id) return;
  const { firstName, lastName, username } = req.body;
  if (!validName(firstName) || !validName(lastName) || !validUsername(username))
    return res.status(400).json({ error: "Add your first name, last name, and a 3–24 character username (letters, numbers, and underscores)." });
  const normalizedUsername = username.toLowerCase();
  if (await User.exists({ username: normalizedUsername, _id: { $ne: id } }))
    return res.status(409).json({ error: "That username is already taken. Try another one." });
  const user = await User.findByIdAndUpdate(id, {
    firstName: firstName.trim(),
    lastName: lastName.trim(),
    username: normalizedUsername,
  }, { new: true });
  if (!user) return res.status(401).json({ error: "Please sign in again." });
  res.json({ firstName: user.firstName, lastName: user.lastName, username: user.username });
}));

app.get("/api/creators/:username", safe(async (req, res) => {
  const user = await User.findOne({ username: req.params.username.toLowerCase() })
    .select("firstName lastName username availability pricing");
  if (!user) return res.status(404).json({ error: "This creator page could not be found." });
  res.json({
    firstName: user.firstName ?? "",
    lastName: user.lastName ?? "",
    username: user.username,
    availability: user.availability ?? [],
    pricing: user.pricing ?? { video: 1500, audio: 800 },
  });
}));

app.post("/api/bookings", safe(async (req, res) => {
  const { creatorUsername, name, email, callType, date, time, message = "" } = req.body;
  const parsedDate = typeof date === "string" ? new Date(`${date}T00:00:00.000Z`) : null;
  if (!validName(name) || !validEmail(emailOf(email)) ||
      !["video", "audio"].includes(callType) ||
      typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      !parsedDate || Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== date ||
      date < new Date().toISOString().slice(0, 10) ||
      typeof time !== "string" || !time.trim() || time.length > 40 ||
      typeof message !== "string" || message.length > 1000)
    return res.status(400).json({ error: "Check the details in your booking request and try again." });
  const creator = await User.findOne({ username: String(creatorUsername ?? "").toLowerCase() })
    .select("pricing availability");
  if (!creator) return res.status(404).json({ error: "This creator page could not be found." });
  const weekday = new Date(`${date}T12:00:00.000Z`).toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" });
  const day = creator.availability?.find((item) => item.name?.toLowerCase() === weekday.toLowerCase());
  if (!day?.on || !day.slots.includes(time))
    return res.status(409).json({ error: "Choose an available day and time from this creator's schedule." });
  const booking = await Booking.create({
    creatorId: creator._id,
    name: name.trim(),
    email: emailOf(email),
    callType,
    date,
    time: time.trim(),
    message: message.trim(),
    price: creator.pricing?.[callType as "video" | "audio"] ?? (callType === "video" ? 1500 : 800),
  });
  res.status(201).json({ ok: true, bookingId: booking.id });
}));

app.get("/api/bookings", safe(async (req, res) => {
  const id = requireUser(req, res);
  if (!id) return;
  const bookings = await Booking.find({ creatorId: id }).sort({ createdAt: -1 }).lean();
  res.json({ bookings });
}));

app.patch("/api/bookings/:id", safe(async (req, res) => {
  const id = requireUser(req, res);
  if (!id) return;
  const { status } = req.body;
  if (status !== "accepted" && status !== "declined")
    return res.status(400).json({ error: "Choose whether to accept or decline this request." });
  const booking = await Booking.findOneAndUpdate(
    { _id: req.params.id, creatorId: id, status: "pending" },
    { status },
    { new: true },
  );
  if (!booking) return res.status(404).json({ error: "This booking request is no longer available." });
  res.json({ booking });
}));

app.get("/api/availability", safe(async (req, res) => {
  const id = requireUser(req, res);
  if (!id) return;
  const user = await User.findById(id).select("availability pricing");
  if (!user) return res.status(401).json({ error: "Please sign in again." });
  res.json({ days: user.availability ?? [], pricing: user.pricing ?? { video: 1500, audio: 800 } });
}));

app.put("/api/availability", safe(async (req, res) => {
  const id = requireUser(req, res);
  if (!id) return;
  const days = req.body.days;
  if (!Array.isArray(days) || days.length !== 7 || days.some((day) =>
    typeof day?.name !== "string" || typeof day.on !== "boolean" ||
    !Array.isArray(day.slots) || day.slots.length > 12 ||
    day.slots.some((slot: unknown) => typeof slot !== "string" || slot.length > 80)
  ))
    return res.status(400).json({ error: "Availability must include seven valid days and time slots." });
  const update: { availability: typeof days; pricing?: { video: number; audio: number } } = { availability: days };
  if (req.body.pricing !== undefined) {
    if (typeof req.body.pricing !== "object" || req.body.pricing === null)
      return res.status(400).json({ error: "Call prices must be zero or more." });
    const video = Number(req.body.pricing.video);
    const audio = Number(req.body.pricing.audio);
    if (!Number.isFinite(video) || video < 0 || video > 10000000 ||
        !Number.isFinite(audio) || audio < 0 || audio > 10000000)
      return res.status(400).json({ error: "Call prices must be between ₹0 and ₹10,000,000." });
    update.pricing = { video, audio };
  }
  const user = await User.findByIdAndUpdate(id, update);
  if (!user) return res.status(401).json({ error: "Please sign in again." });
  res.json({ ok: true });
}));

const dist = path.join(__dirname, "../../client/dist");
app.use(express.static(dist));
app.get("*", (_req, res) => res.sendFile(path.join(dist, "index.html")));

mongoose.connect(MONGO_URI).then(() => app.listen(Number(PORT), () => console.log("Running on " + PORT)));
