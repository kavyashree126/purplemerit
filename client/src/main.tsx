import { createRoot } from "react-dom/client";
import { FormEvent, useEffect, useState } from "react";
import "./style.css";
import Bookings from "./Bookings";

type Step = "email" | "password" | "profile" | "done" | "landing" | "reset" | "inbox" | "phone" | "otp";
type AuthMode = "register" | "login";
type Profile = { email: string; firstName: string; lastName: string; username: string; pricing: { video: number; audio: number } };
type PublicCreator = { firstName: string; lastName: string; username: string; availability: { name: string; on: boolean; slots: string[] }[]; pricing: { video: number; audio: number } };

async function api<T extends object = Record<string, unknown>>(url: string, token = "", body?: object, method = "POST"): Promise<T> {
  const response = await fetch(url, {
    method,
    headers: {
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const data = await response.json().catch(() => ({})) as Record<string, unknown>;
  if (!response.ok) throw new Error(typeof data.error === "string" ? data.error : "Something went wrong. Try again.");
  return data as T;
}

function App() {
  const creatorPath = window.location.pathname.match(/^\/book\/([^/]+)\/?$/);
  const resetPath = window.location.pathname === "/reset-password";
  const resetToken = new URLSearchParams(window.location.search).get("token") ?? "";
  const [step, setStep] = useState<Step>("landing");
  const [mode, setMode] = useState<AuthMode>("register");
  const [f, setF] = useState({ email: "", password: "", firstName: "", lastName: "", username: "" });
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [token, setToken] = useState(() => localStorage.getItem("creator_token") ?? "");
  const [creator, setCreator] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(Boolean(localStorage.getItem("creator_token")));
  const [busy, setBusy] = useState(false);
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [resendSeconds, setResendSeconds] = useState(0);
  const [resetNotice, setResetNotice] = useState("");
  const [developmentOtpCode, setDevelopmentOtpCode] = useState("");

  useEffect(() => {
    if (creatorPath || resetPath || !token) {
      setLoading(false);
      return;
    }
    api<Profile>("/api/me", token, undefined, "GET")
      .then((profile) => {
        setCreator(profile);
        setF((current) => ({ ...current, email: profile.email, firstName: profile.firstName, lastName: profile.lastName, username: profile.username }));
        setStep(profile.username ? "done" : "profile");
      })
      .catch(() => {
        localStorage.removeItem("creator_token");
        setToken("");
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (step !== "otp" || resendSeconds === 0) return;
    const timer = window.setTimeout(() => setResendSeconds((seconds) => Math.max(0, seconds - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [step, resendSeconds]);

  const go = (next: Step) => { setStep(next); setError(""); };
  const begin = (nextMode: AuthMode) => {
    setMode(nextMode);
    setF({ email: "", password: "", firstName: "", lastName: "", username: "" });
    go("email");
  };
  const back = (next: Step) => <button type="button" className="link back" aria-label="Back" onClick={() => go(next)}>←</button>;
  const chip = <div className="chip">{f.email}<button type="button" className="link" onClick={() => go("email")}>Edit</button></div>;
  const submit = (action: () => Promise<void>) => async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    setBusy(true);
    try { await action(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Something went wrong. Try again."); }
    finally { setBusy(false); }
  };
  const saveToken = (nextToken: string) => {
    localStorage.setItem("creator_token", nextToken);
    setToken(nextToken);
  };
  const signOut = () => {
    localStorage.removeItem("creator_token");
    setToken("");
    setCreator(null);
    begin("login");
  };

  if (creatorPath) return <PublicBooking username={decodeURIComponent(creatorPath[1])} />;
  if (resetPath) return <PasswordReset token={resetToken} />;
  if (loading) return <div className="loading">Loading…</div>;
  if (step === "done" && token && creator) return <Bookings token={token} creator={creator} setCreator={setCreator} onSignOut={signOut} />;

  if (step === "landing") return (
    <div className="landing">
      <header><i /><nav><span>Nav 1</span><span>Nav 2</span><span>Nav 3</span><span>Nav 4</span></nav><div><button className="link" onClick={() => begin("login")}>Sign In</button><button className="primary" onClick={() => begin("register")}>Join as a Creator</button></div></header>
      <small>PLACEHOLDER EYEBROW TEXT</small>
      <h1>Lo-Fi Dummy Headline Goes<br />Here</h1>
      <p>Placeholder supporting copy for the dummy landing page. This text stands in for real messaging until content is finalized.</p>
      <section><button className="primary" onClick={() => begin("register")}>Get Started</button><button className="outline">Learn More</button></section>
      <figure>IMAGE PLACEHOLDER</figure>
    </div>
  );

  const input = (key: keyof typeof f, placeholder: string, type = "text") => (
    <input aria-label={placeholder} className={error ? "bad" : ""} type={type} placeholder={placeholder}
      value={f[key]} onChange={(event) => { setF({ ...f, [key]: event.target.value }); setError(""); }} />
  );
  const message = error && <p className="error" role="alert">ⓘ {error}</p>;

  return (
    <>
      <div className="backdrop" aria-hidden>
        <h1>Lo-Fi Dummy Headline Goes<br />Here</h1><div />
      </div>
      <main className={step === "profile" ? "card narrow" : "card"}>
        {step === "email" && (
          <form noValidate onSubmit={submit(async () => {
            if (!/^\S+@\S+\.\S+$/.test(f.email)) throw new Error("Please enter a valid email address.");
            go("password");
          })}>
            <div className="logo" />
            <h2>Welcome to Creators.app</h2>
            <p className="sub">Please sign in or sign up below.</p>
            <div className="row"><b>Email</b><button type="button" className="link" onClick={() => go("phone")}>▯ Use Mobile Number</button></div>
            {input("email", "you@email.com", "email")}
            {message}
            <button className="primary" disabled={!f.email || busy}>Continue with Email</button>
            <hr />
            {["Google", "Apple"].map((provider) => (
              <button key={provider} type="button" className="social" onClick={() => setError(`${provider} sign-in is not available yet.`)}>
                <b>{provider === "Google" ? "G" : ""}</b> Sign in with {provider}
              </button>
            ))}
          </form>
        )}

        {step === "password" && (
          <form onSubmit={submit(async () => {
            const result = await api<{ token: string; profileComplete: boolean }>(`/api/auth/${mode}`, "", { email: f.email, password: f.password });
            saveToken(result.token);
            if (result.profileComplete) {
              const profile = await api<Profile>("/api/me", result.token, undefined, "GET");
              setCreator(profile);
              setStep("done");
            } else {
              setStep("profile");
            }
          })}>
            {back("email")}
            {chip}
            <h3>{mode === "login" ? "Enter your password" : "Create a password"}</h3>
            <p className="hint">{mode === "login" ? "Welcome back! Enter your password to continue." : "You're creating a new Creators.app account."}</p>
            <div className="pw">
              {input("password", mode === "login" ? "Enter your password" : "Create a password", show ? "text" : "password")}
              <button type="button" className="link" onClick={() => setShow(!show)}>{show ? "Hide" : "Show"}</button>
            </div>
            {message}
            {mode === "login" && <button type="button" className="link right" onClick={() => go("reset")}>Forgot password?</button>}
            {mode === "register" && <p className="hint">Use at least 8 characters.</p>}
            <button className="primary" disabled={busy || (mode === "login" ? !f.password : f.password.length < 8)}>{busy ? "Please wait…" : mode === "login" ? "Log in" : "Create account"}</button>
          </form>
        )}

        {step === "reset" && (
          <form onSubmit={submit(async () => {
            const result = await api<{ message: string }>("/api/auth/password-reset", "", { email: f.email });
            setResetNotice(result.message);
            go("inbox");
          })}>
            {back("password")}{chip}
            <h3>Reset your password</h3>
            <p className="hint">We'll send a reset link to the email above.</p>
            {message}
            <button className="primary" disabled={busy}>{busy ? "Sending…" : "Send Reset Link"}</button>
          </form>
        )}

        {step === "inbox" && (
          <form>
            {back("reset")}{chip}
            <h3>Check your inbox</h3>
            <p className="hint">{resetNotice || `If an account exists, a reset link will be sent to ${f.email}.`}</p>
            <button type="button" className="primary" onClick={() => { setMode("login"); go("password"); }}>Back to Log In</button>
            <p className="hint">Didn't get it? <button type="button" className="link" onClick={() => go("reset")}>Resend link</button></p>
          </form>
        )}

        {step === "phone" && (
          <form onSubmit={submit(async () => {
            const result = await api<{ developmentCode: string }>("/api/auth/otp/request", "", { phone });
            setCode("");
            setDevelopmentOtpCode(result.developmentCode);
            setResendSeconds(30);
            go("otp");
          })}>
            <div className="logo" />
            <h2>Welcome to Creators.app</h2>
            <p className="sub">Please sign in or sign up below.</p>
            <div className="row"><b>Mobile number</b><button type="button" className="link" onClick={() => go("email")}>✉ Use Email</button></div>
            <input type="tel" aria-label="Mobile number" placeholder="Your mobile number" value={phone} onChange={(event) => setPhone(event.target.value)} />
            {message}
            <button className="primary" disabled={busy || phone.replace(/\D/g, "").length < 10}>{busy ? "Sending…" : "Send Code"}</button>
          </form>
        )}

        {step === "otp" && (
          <form onSubmit={submit(async () => {
            const result = await api<{ token: string; profileComplete: boolean }>("/api/auth/otp/verify", "", { phone, code });
            saveToken(result.token);
            if (result.profileComplete) {
              const profile = await api<Profile>("/api/me", result.token, undefined, "GET");
              setCreator(profile);
              setStep("done");
            } else {
              setStep("profile");
            }
          })}>
            {back("phone")}
            <h3>Enter verification code</h3>
          <p className="hint">{developmentOtpCode ? `Development code: ${developmentOtpCode}` : `We sent a 6-digit code to ${phone}.`}</p>
            <label className={error ? "otp bad" : "otp"}>
              <input aria-label="Verification code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} autoFocus value={code}
                onChange={(event) => { setCode(event.target.value.replace(/\D/g, "")); setError(""); }} />
              {Array.from({ length: 6 }, (_, index) => <span key={index}>{code[index]}</span>)}
            </label>
            {message}
            <p className="sub">Didn't get a code? <button type="button" className="link" disabled={busy || resendSeconds > 0} onClick={async () => {
              setBusy(true);
              setError("");
              try {
                const result = await api<{ developmentCode: string }>("/api/auth/otp/request", "", { phone });
                setDevelopmentOtpCode(result.developmentCode);
                setResendSeconds(30);
              } catch (reason) {
                setError(reason instanceof Error ? reason.message : "Couldn't resend the code.");
              } finally {
                setBusy(false);
              }
            }}>{resendSeconds > 0 ? `Resend in 00:${String(resendSeconds).padStart(2, "0")}` : "Resend code"}</button></p>
            <button className="primary" disabled={busy || code.length !== 6}>{busy ? "Verifying…" : "Verify"}</button>
          </form>
        )}
        {step === "profile" && token && (
          <form onSubmit={submit(async () => {
            const saved = await api<{ firstName: string; lastName: string; username: string }>("/api/profile", token, f, "PUT");
            const profile = await api<Profile>("/api/me", token, undefined, "GET");
            setF({ ...f, ...saved });
            setCreator(profile);
            setStep("done");
          })}>
            <h2 className="big">Complete your profile</h2>
            <p className="sub">This is how fans will see you.</p>
            <div className="logo avatar">👤</div>
            <div className="row two">
              <label>First Name{input("firstName", "First name")}</label>
              <label>Last Name{input("lastName", "Last name")}</label>
            </div>
            <label>Username{input("username", "Choose a username")}</label>
            {message}
            <button className="primary" disabled={busy || !f.firstName || !f.lastName || !f.username}>{busy ? "Saving…" : "Continue"}</button>
          </form>
        )}
      </main>
    </>
  );
}

function PasswordReset({ token }: { token: string }) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    if (!token) {
      setError("This password reset link is invalid or has expired. Request a new one.");
      return;
    }
    if (password !== confirm) {
      setError("The passwords don't match.");
      return;
    }
    setBusy(true);
    try {
      await api("/api/auth/password-reset/confirm", "", { token, password });
      setDone(true);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Couldn't reset your password.");
    } finally {
      setBusy(false);
    }
  };

  return <>
    <div className="backdrop" aria-hidden><h1>Lo-Fi Dummy Headline Goes<br />Here</h1><div /></div>
    <main className="card">
      {done ? <form><h3>Password reset</h3><p className="hint">Your password has been updated.</p><button type="button" className="primary" onClick={() => window.location.assign("/")}>Back to Log In</button></form> : <form onSubmit={submit}>
        <h3>Reset your password</h3>
        <p className="hint">Choose a new password for your account.</p>
        <label>New password<input type="password" autoComplete="new-password" minLength={8} maxLength={128} required value={password} onChange={(event) => setPassword(event.target.value)} /></label>
        <label>Confirm password<input type="password" autoComplete="new-password" minLength={8} maxLength={128} required value={confirm} onChange={(event) => setConfirm(event.target.value)} /></label>
        {error && <p className="error" role="alert">ⓘ {error}</p>}
        <button className="primary" disabled={busy}>{busy ? "Resetting…" : "Reset Password"}</button>
      </form>}
    </main>
  </>;
}

function PublicBooking({ username }: { username: string }) {
  const [creator, setCreator] = useState<PublicCreator | null>(null);
  const [form, setForm] = useState({ name: "", email: "", callType: "video", date: "", time: "", message: "" });
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<PublicCreator>(`/api/creators/${encodeURIComponent(username)}`, "", undefined, "GET")
      .then(setCreator)
      .catch((reason) => setError(reason instanceof Error ? reason.message : "Couldn't load this creator."));
  }, [username]);

  if (!creator) return <div className="public-booking"><main className="card">{error || "Loading…"}</main></div>;
  const date = form.date ? new Date(`${form.date}T12:00:00.000Z`).toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" }) : "";
  const slots = creator.availability.find((day) => day.on && day.name === date)?.slots ?? [];
  const submitBooking = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      await api("/api/bookings", "", { ...form, creatorUsername: username });
      setSent(true);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Couldn't send your request.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="public-booking">
      <header><a href="/">Creators.app</a></header>
      <main className="card public-card">
        {sent ? <><h2>Request sent</h2><p className="sub">Your booking request has been sent to {creator.firstName}.</p></> : <>
          <h2>Book a call with {creator.firstName} {creator.lastName}</h2>
          <p className="sub">Choose a time and send a booking request.</p>
          <form onSubmit={submitBooking}>
            <label>Name<input required maxLength={100} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></label>
            <label>Email<input type="email" required value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} /></label>
            <label>Call type<select value={form.callType} onChange={(event) => setForm({ ...form, callType: event.target.value })}><option value="video">Video call · ₹{creator.pricing.video}</option><option value="audio">Audio call · ₹{creator.pricing.audio}</option></select></label>
            <label>Date<input type="date" required min={new Date().toISOString().slice(0, 10)} value={form.date} onChange={(event) => setForm({ ...form, date: event.target.value, time: "" })} /></label>
            <label>Available time<select required value={form.time} onChange={(event) => setForm({ ...form, time: event.target.value })}><option value="">Choose a time</option>{slots.map((slot) => <option key={slot}>{slot}</option>)}</select></label>
            <label>Message<textarea rows={3} maxLength={1000} value={form.message} onChange={(event) => setForm({ ...form, message: event.target.value })} /></label>
            {error && <p className="error" role="alert">{error}</p>}
            <button className="primary" disabled={busy || !slots.length}>{busy ? "Sending…" : "Send booking request"}</button>
          </form>
        </>}
      </main>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
