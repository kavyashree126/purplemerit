import { useState, FormEvent } from "react";
import { createRoot } from "react-dom/client";
import "./style.css";
import Bookings from "./Bookings";

type Step = "email" | "password" | "profile" | "done" | "landing" | "reset" | "inbox" | "phone" | "otp";

async function api(url: string, body: object, token = "", method = "POST") {
  const r = await fetch(url, { method, headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify(body) });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error ?? "Something went wrong. Try again.");
  return data;
}

function App() {
  const [step, setStep] = useState<Step>("landing");
  const [f, setF] = useState({ email: "", password: "", firstName: "", lastName: "", username: "" });
  const [exists, setExists] = useState(false);
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const go = (s: Step) => { setStep(s); setError(""); };
  const back = (s: Step) => <button type="button" className="link back" aria-label="Back" onClick={() => go(s)}>←</button>;
  const chip = <div className="chip">{f.email}<button type="button" className="link" onClick={() => go("email")}>Edit</button></div>;

  if (step === "done") return <Bookings token={token} />;

  if (step === "landing") return (
    <div className="landing">
      <header><i /><nav><span>Nav 1</span><span>Nav 2</span><span>Nav 3</span><span>Nav 4</span></nav><div><button className="link" onClick={() => go("email")}>Sign In</button><button className="primary" onClick={() => go("email")}>Join as a Creator</button></div></header>
      <small>PLACEHOLDER EYEBROW TEXT</small>
      <h1>Lo-Fi Dummy Headline Goes<br />Here</h1>
      <p>Placeholder supporting copy for the dummy landing page. This text stands in for real messaging until content is finalized.</p>
      <section><button className="primary" onClick={() => go("email")}>Get Started</button><button className="outline">Learn More</button></section>
      <figure>IMAGE PLACEHOLDER</figure>
    </div>
  );

  const input = (key: keyof typeof f, placeholder: string, type = "text") => (
    <input aria-label={placeholder} className={error ? "bad" : ""} type={type} placeholder={placeholder}
      value={f[key]} onChange={(e) => { setF({ ...f, [key]: e.target.value }); setError(""); }} />
  );
  const submit = (fn: () => Promise<void>) => async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try { await fn(); } catch (err) { setError((err as Error).message); }
    setBusy(false);
  };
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
            setExists((await api("/api/check", f)).exists);
            setStep("password");
          })}>
            <div className="logo" />
            <h2>Welcome to Creators.app</h2>
            <p className="sub">Please sign in or sign up below.</p>
            <div className="row"><b>Email</b><button type="button" className="link" onClick={() => go("phone")}>▯ Use Mobile Number</button></div>
            {input("email", "you@email.com", "email")}
            {message}
            <button className="primary" disabled={!f.email || busy}>Continue with Email</button>
            <hr />
            {["Google", "Apple"].map((p) => (
              <button key={p} type="button" className="social" onClick={() => setError(`${p} sign-in is not available yet.`)}>
                <b>{p === "Google" ? "G" : ""}</b> Sign in with {p}
              </button>
            ))}
          </form>
        )}

        {step === "password" && (
          <form onSubmit={submit(async () => {
            const res = await api("/api/auth", f);
            setToken(res.token);
            setStep(res.username ? "done" : "profile");
          })}>
            <button type="button" className="link back" aria-label="Back" onClick={() => { setStep("email"); setError(""); }}>←</button>
            <div className="chip">{f.email}<button type="button" className="link" onClick={() => setStep("email")}>Edit</button></div>
            <h3>{exists ? "Enter your password" : "Create a password"}</h3>
            <p className="hint">{exists ? "Welcome back! Enter your password to continue." : "You're creating a new Creators.app account."}</p>
            <div className="pw">
              {input("password", exists ? "Enter your password" : "Create a password", show ? "text" : "password")}
              <button type="button" className="link" onClick={() => setShow(!show)}>{show ? "Hide" : "Show"}</button>
            </div>
            {message}
            {exists && <button type="button" className="link right" onClick={() => go("reset")}>Forgot password?</button>}
            {!exists && <p className="hint">Use at least 8 characters.</p>}
            <button className="primary" disabled={busy || (exists ? !f.password : f.password.length < 8)}>{exists ? "Log in" : "Create account"}</button>
          </form>
        )}

        {step === "reset" && (
          <form onSubmit={(e) => { e.preventDefault(); go("inbox"); }}>
            {back("password")}{chip}
            <h3>Reset your password</h3>
            <p className="hint">We'll send a reset link to the email above.</p>
            <button className="primary">Send Reset Link</button>
          </form>
        )}

        {step === "inbox" && (
          <form onSubmit={(e) => { e.preventDefault(); go("password"); }}>
            {back("reset")}{chip}
            <h3>Check your inbox</h3>
            <p className="hint">We've sent a password reset link to {f.email}.</p>
            <button className="primary">Back to Log In</button>
            <p className="hint">Didn't get it? <b>Resend link</b></p>
          </form>
        )}

        {step === "phone" && (
          <form onSubmit={(e) => { e.preventDefault(); setCode(""); go("otp"); }}>
            <div className="logo" />
            <h2>Welcome to Creators.app</h2>
            <p className="sub">Please sign in or sign up below.</p>
            <div className="row"><b>Mobile number</b><button type="button" className="link" onClick={() => go("email")}>✉ Use Email</button></div>
            <input type="tel" aria-label="Mobile number" placeholder="Your mobile number" value={phone} onChange={(e) => setPhone(e.target.value)} />
            <button className="primary" disabled={phone.replace(/\D/g, "").length < 10}>Send Code</button>
          </form>
        )}

        {step === "otp" && (
          <form onSubmit={submit(async () => {
            const res = await api("/api/otp", { phone, code });
            setToken(res.token);
            go(res.username ? "done" : "profile");
          })}>
            {back("phone")}
            <h3>Enter verification code</h3>
            <p className="hint">We sent a 6-digit code to {phone}.</p>
            <label className={error ? "otp bad" : "otp"}>
              <input aria-label="Verification code" inputMode="numeric" maxLength={6} autoFocus value={code}
                onChange={(e) => { setCode(e.target.value.replace(/\D/g, "")); setError(""); }} />
              {Array.from({ length: 6 }, (_, i) => <span key={i}>{code[i]}</span>)}
            </label>
            {message}
            <p className="sub">Didn't get a code? <b>Resend in 00:30</b></p>
            <button className="primary" disabled={code.length < 6 || busy}>Verify</button>
          </form>
        )}

        {step === "profile" && (
          <form onSubmit={submit(async () => {
            await api("/api/profile", f, token, "PUT");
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
            <button className="primary" disabled={busy || !f.firstName || !f.lastName || !f.username}>Continue</button>
          </form>
        )}

        
      </main>
    </>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
