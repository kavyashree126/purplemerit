import { useEffect, useState } from "react";
import "./bookings.css";

type Day = { name: string; on: boolean; slots: string[] };
type BookingRequest = { name: string; price: string };
type Pricing = { video: number; audio: number };
const initial: Day[] = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"].map((name, i) => ({
  name, on: i < 6,
  slots: i === 2 || i > 3 ? ["10:00 AM - 1:00 PM"] : ["10:00 AM - 1:00 PM", "2:00 - 6:00 PM"],
}));
const defaultPricing: Pricing = { video: 1500, audio: 800 };
const nav = [["OVERVIEW", "Home", "Bookings", "Messages", "Analytics"], ["EARN", "Brands & Work", "DM Automation", "Scheduling Posts"], ["MORE", "Wallet & Earnings", "Learn & Earn"]];

export default function Bookings({ token }: { token: string }) {
  const [view, setView] = useState<"intro" | "availability" | "calls">("intro");
  const [days, setDays] = useState(initial);
  const [pricing, setPricing] = useState(defaultPricing);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [requests, setRequests] = useState<BookingRequest[]>([{ name: "Priya Sharma", price: "₹1,500" }, { name: "Rohan Mehra", price: "₹800" }]);
  const headers = { "Content-Type": "application/json", Authorization: `Bearer ${token}` };

  useEffect(() => {
    fetch("/api/availability", { headers })
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok) throw new Error(data.error ?? "Couldn't load your availability.");
        if (data.days?.length) setDays(data.days);
        if (data.pricing) setPricing({ video: data.pricing.video ?? defaultPricing.video, audio: data.pricing.audio ?? defaultPricing.audio });
      })
      .catch((error: Error) => setNote(error.message));
  }, [token]);

  const save = async () => {
    setSaving(true);
    try {
      const r = await fetch("/api/availability", { method: "PUT", headers, body: JSON.stringify({ days, pricing }) });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error ?? "Couldn't save. Try again.");
      setNote("Changes saved");
      setView("calls");
    } catch (error) {
      setNote(error instanceof Error ? error.message : "Couldn't save. Try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="dash">
      <aside>
        <b className="brand"><i aria-hidden="true" />Creators.app</b>
        {nav.map(([group, ...items]) => (
          <div key={group}><small>{group}</small>
            {items.map((n) => <button key={n} className={n === "Bookings" ? "on" : ""} onClick={() => n === "Bookings" && setView("intro")}>{n}</button>)}
          </div>
        ))}
      </aside>
      <main>
        <nav className="booking-tabs" aria-label="Bookings sections">
          <button className={view === "intro" ? "selected" : ""} onClick={() => setView("intro")}>Overview</button>
          <button className={view === "availability" ? "selected" : ""} onClick={() => setView("availability")}>Availability & pricing</button>
          <button className={view === "calls" ? "selected" : ""} onClick={() => setView("calls")}>Requests</button>
        </nav>
        {view === "intro" && <>
          <div className="page-title"><div><h1>Bookings</h1><p>Get booked for 1:1 calls by fans and brands.</p></div></div>
          <section className="hero">
            <small>BOOKINGS · 1:1 CALLS</small>
            <h2>Get paid for your time,<br />and let brands come to you</h2>
            <p>Fans book paid video or voice calls with you. Brands book calls to talk collabs. You set the hours and prices, and approve every request.</p>
            <button className="light" onClick={() => setView("availability")}>Set up bookings ↗</button>
          </section>
          <section className="box two">
            <div><h3>Set your hours & prices</h3><p>Pick when people can book you and what each call costs, all on one page.</p><button className="dark" onClick={() => setView("availability")}>Set hours & prices</button></div>
            <div><h3>Let AI take brand calls</h3><p>Your AI agent talks in your voice, finds out budget and timeline, and sends you a summary.</p></div>
          </section>
        </>}

        {view === "availability" && <>
          <button className="plain" onClick={() => setView("intro")}>← Bookings</button>
          <header className="availability-header"><div><h1>Availability</h1><p>Set when people can book you, and what your calls cost.</p></div><button className="dark" disabled={saving} onClick={save}>{saving ? "Saving…" : "Save changes"}</button></header>
          <section className="box availability-box">
            <div className="section-heading"><div><h3>Weekly hours</h3><p>Choose the days and hours you’re available for calls.</p></div><span className="timezone">IST · India Standard Time</span></div>
            {days.map((d, i) => (
              <div className={`day${d.on ? "" : " day-off"}`} key={d.name}>
                <label className="day-toggle"><input type="checkbox" checked={d.on} onChange={() => { setDays(days.map((x, j) => j === i ? { ...x, on: !x.on } : x)); setNote(""); }} /> <span>{d.name}</span></label>
                {d.on ? <div className="slots">
                  {d.slots.map((s, slotIndex) => (
                    <div className="slot" key={`${d.name}-${slotIndex}`}>
                      <input aria-label={`${d.name} time slot ${slotIndex + 1}`} value={s} onChange={(e) => setDays(days.map((x, j) => j === i ? { ...x, slots: x.slots.map((value, k) => k === slotIndex ? e.target.value : value) } : x))} />
                      <button type="button" className="remove-slot" aria-label={`Remove ${d.name} time slot ${slotIndex + 1}`} onClick={() => setDays(days.map((x, j) => j === i ? { ...x, slots: x.slots.filter((_, k) => k !== slotIndex) } : x))}>×</button>
                    </div>
                  ))}
                  <button type="button" className="add-slot" onClick={() => setDays(days.map((x, j) => j === i ? { ...x, slots: [...x.slots, "10:00 AM - 1:00 PM"] } : x))}>＋ Add time</button>
                </div> : <em>Unavailable</em>}
              </div>
            ))}
          </section>
          <section className="box pricing-box">
            <div className="section-heading"><div><h3>Call pricing</h3><p>Set your rate for each type of 1:1 call.</p></div></div>
            <div className="pricing-fields">
              <label>Video call price <span className="price-input"><span>₹</span><input type="number" min="0" step="50" value={pricing.video} onChange={(e) => setPricing({ ...pricing, video: Number(e.target.value) })} /></span></label>
              <label>Audio call price <span className="price-input"><span>₹</span><input type="number" min="0" step="50" value={pricing.audio} onChange={(e) => setPricing({ ...pricing, audio: Number(e.target.value) })} /></span></label>
            </div>
          </section>
          <p className="status-note" role="status">{note}</p>
        </>}

        {view === "calls" && <>
          <header><div><h1>Bookings</h1><p>Manage 1:1 call requests from fans and brands, and view upcoming calls.</p></div><button className="plain" onClick={() => setView("availability")}>Manage availability & pricing</button></header>
          <p className="status-note" role="status">{note}</p>
          <div className="stats">{[["Total requests", String(requests.length)], ["Total video calls", "0"], ["Total audio calls", "0"], ["Total earnings", "₹0"]].map(([s, value]) => <div className="box" key={s}><small>{s}</small><h2>{value}</h2><small className="green">Updated just now</small></div>)}</div>
          <h3>NEEDS YOUR RESPONSE</h3>
          {requests.length === 0 && <p>No requests waiting.</p>}
          {requests.map(({ name, price }) => (
            <div className="box req" key={name}><b>{name}</b><b>{price}</b>
              {["Decline", "Accept"].map((a) => <button key={a} className={a === "Accept" ? "dark" : "plain"} onClick={() => { setRequests(requests.filter((r) => r.name !== name)); setNote(`${a === "Accept" ? "Accepted" : "Declined"} ${name}'s request.`); }}>{a}</button>)}
            </div>
          ))}
          <h3>UPCOMING</h3>
          {["Kabir Singh", "Ananya Rao", "Meera Iyer"].map((n) => <div className="box req" key={n}><b>{n}</b><span /><button className="plain">Details</button></div>)}
        </>}
      </main>
    </div>
  );
}
