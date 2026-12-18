import { useEffect, useMemo, useState } from "react";
import "./bookings.css";

type Day = { name: string; on: boolean; slots: string[] };
type Pricing = { video: number; audio: number };
type Booking = {
  _id: string;
  name: string;
  email: string;
  callType: "video" | "audio";
  date: string;
  time: string;
  message: string;
  price: number;
  status: "pending" | "accepted" | "declined";
};
type Creator = { email: string; firstName: string; lastName: string; username: string; pricing: Pricing };
type Props = { token: string; creator: Creator; setCreator: (creator: Creator) => void; onSignOut: () => void };
type View = "intro" | "availability" | "calls";

const initial: Day[] = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"].map((name, i) => ({
  name,
  on: i < 6,
  slots: i === 2 || i > 3 ? ["10:00 AM - 1:00 PM"] : ["10:00 AM - 1:00 PM", "2:00 - 6:00 PM"],
}));
const defaultPricing: Pricing = { video: 1500, audio: 800 };

async function request<T>(url: string, token: string, method = "GET", body?: object): Promise<T> {
  const response = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error ?? "Something went wrong. Try again.");
  return data as T;
}

const currency = (amount: number) => `₹${amount.toLocaleString("en-IN")}`;

export default function Bookings({ token, creator, setCreator, onSignOut }: Props) {
  const [view, setView] = useState<View>("intro");
  const [days, setDays] = useState(initial);
  const [pricing, setPricing] = useState(creator.pricing ?? defaultPricing);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<Booking | null>(null);
  const [actingOn, setActingOn] = useState("");
  const headers = { Authorization: `Bearer ${token}` };
  const pending = useMemo(() => bookings.filter((booking) => booking.status === "pending"), [bookings]);
  const upcoming = useMemo(() => bookings.filter((booking) => booking.status === "accepted" && booking.date >= new Date().toISOString().slice(0, 10)), [bookings]);

  useEffect(() => {
    Promise.all([
      request<{ bookings: Booking[] }>("/api/bookings", token),
      request<{ days: Day[]; pricing: Pricing }>("/api/availability", token),
    ]).then(([bookingData, availability]) => {
      setBookings(bookingData.bookings);
      if (availability.days?.length) setDays(availability.days);
      if (availability.pricing) setPricing(availability.pricing);
    }).catch((error: Error) => setNote(error.message)).finally(() => setLoading(false));
  }, [token]);

  const save = async () => {
    setSaving(true);
    try {
      await request("/api/availability", token, "PUT", { days, pricing });
      setCreator({ ...creator, pricing });
      setNote("Changes saved");
    } catch (error) {
      setNote(error instanceof Error ? error.message : "Couldn't save. Try again.");
    } finally {
      setSaving(false);
    }
  };

  const decide = async (booking: Booking, status: "accepted" | "declined") => {
    setActingOn(booking._id);
    try {
      const data = await request<{ booking: Booking }>(`/api/bookings/${booking._id}`, token, "PATCH", { status });
      setBookings((current) => current.map((item) => item._id === booking._id ? data.booking : item));
      setSelected(null);
      setNote(`${status === "accepted" ? "Accepted" : "Declined"} ${booking.name}'s request.`);
    } catch (error) {
      setNote(error instanceof Error ? error.message : "Couldn't update this request.");
    } finally {
      setActingOn("");
    }
  };

  const profileUrl = `${window.location.origin}/book/${creator.username}`;
  const totalEarnings = bookings.filter((booking) => booking.status === "accepted").reduce((sum, booking) => sum + booking.price, 0);
  const videos = bookings.filter((booking) => booking.status === "accepted" && booking.callType === "video").length;
  const audios = bookings.filter((booking) => booking.status === "accepted" && booking.callType === "audio").length;

  return (
    <div className="dash">
      <aside>
        <b className="brand"><i aria-hidden="true" />Creators.app</b>
        <div><small>OVERVIEW</small>
          {["Home", "Bookings", "Messages", "Analytics"].map((item) => (
            <button key={item} className={item === "Bookings" ? "on" : ""} onClick={() => item === "Bookings" && setView("intro")}>{item}</button>
          ))}
        </div>
        <div><small>EARN</small>
          {["Brands & Work", "DM Automation", "Scheduling Posts"].map((item) => <button key={item}>{item}</button>)}
        </div>
        <div><small>MORE</small>
          {["Wallet & Earnings", "Learn & Earn"].map((item) => <button key={item}>{item}</button>)}
        </div>
        <div className="account-footer"><b>{creator.firstName} {creator.lastName}</b><button onClick={onSignOut}>Sign out</button></div>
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
            <a className="creator-booking-link" href={profileUrl} target="_blank" rel="noreferrer">{profileUrl}</a>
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
            {days.map((day, index) => (
              <div className={`day${day.on ? "" : " day-off"}`} key={day.name}>
                <label className="day-toggle"><input type="checkbox" checked={day.on} onChange={() => setDays((current) => current.map((item, i) => i === index ? { ...item, on: !item.on } : item))} /><span>{day.name}</span></label>
                {day.on ? <div className="slots">
                  {day.slots.map((slot, slotIndex) => <div className="slot" key={`${day.name}-${slotIndex}`}>
                    <input aria-label={`${day.name} time slot ${slotIndex + 1}`} value={slot} onChange={(event) => setDays((current) => current.map((item, i) => i === index ? { ...item, slots: item.slots.map((value, j) => j === slotIndex ? event.target.value : value) } : item))} />
                    <button type="button" className="remove-slot" aria-label={`Remove ${day.name} time slot ${slotIndex + 1}`} onClick={() => setDays((current) => current.map((item, i) => i === index ? { ...item, slots: item.slots.filter((_, j) => j !== slotIndex) } : item))}>×</button>
                  </div>)}
                  <button type="button" className="add-slot" disabled={day.slots.length >= 12} onClick={() => setDays((current) => current.map((item, i) => i === index ? { ...item, slots: [...item.slots, "10:00 AM - 1:00 PM"] } : item))}>＋ Add time</button>
                </div> : <em>Unavailable</em>}
              </div>
            ))}
          </section>
          <section className="box pricing-box">
            <div className="section-heading"><div><h3>Call pricing</h3><p>Set your rate for each type of 1:1 call.</p></div></div>
            <div className="pricing-fields">
              <label>Video call price <span className="price-input"><span>₹</span><input type="number" min="0" step="50" value={pricing.video} onChange={(event) => setPricing({ ...pricing, video: Number(event.target.value) })} /></span></label>
              <label>Audio call price <span className="price-input"><span>₹</span><input type="number" min="0" step="50" value={pricing.audio} onChange={(event) => setPricing({ ...pricing, audio: Number(event.target.value) })} /></span></label>
            </div>
          </section>
          <p className="status-note" role="status">{note}</p>
        </>}

        {view === "calls" && <>
          <header><div><h1>Bookings</h1><p>Manage 1:1 call requests from fans and brands, and view upcoming calls.</p></div><button className="plain" onClick={() => setView("availability")}>Manage availability & pricing</button></header>
          <p className="status-note" role="status">{note}</p>
          <div className="stats">
            {[["Total requests", String(bookings.length)], ["Total video calls", String(videos)], ["Total audio calls", String(audios)], ["Total earnings", currency(totalEarnings)]].map(([label, value]) => <div className="box" key={label}><small>{label}</small><h2>{value}</h2><small className="green">Updated just now</small></div>)}
          </div>
          <h3>NEEDS YOUR RESPONSE</h3>
          {loading && <p>Loading requests…</p>}
          {!loading && pending.length === 0 && <p>No requests waiting.</p>}
          {pending.map((booking) => <div className="box req" key={booking._id}>
            <button className="booking-name" onClick={() => setSelected(booking)}>{booking.name}</button><span>{booking.callType === "video" ? "Video" : "Audio"} · {booking.date} · {booking.time}</span><b>{currency(booking.price)}</b>
            {["Decline", "Accept"].map((action) => <button key={action} className={action === "Accept" ? "dark" : "plain"} disabled={actingOn === booking._id} onClick={() => decide(booking, action === "Accept" ? "accepted" : "declined")}>{action}</button>)}
          </div>)}
          <h3>UPCOMING</h3>
          {!loading && upcoming.length === 0 && <p>No upcoming bookings.</p>}
          {upcoming.map((booking) => <div className="box req" key={booking._id}><b>{booking.name}</b><span>{booking.callType === "video" ? "Video" : "Audio"} · {booking.date} · {booking.time}</span><b>{currency(booking.price)}</b><button className="plain" onClick={() => setSelected(booking)}>Details</button></div>)}
        </>}
      </main>
      {selected && <div className="booking-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelected(null); }}><section className="booking-modal" role="dialog" aria-modal="true" aria-labelledby="booking-name"><button className="modal-close" aria-label="Close" onClick={() => setSelected(null)}>×</button><h2 id="booking-name">{selected.name}</h2><p>{selected.email}</p><p>{selected.callType === "video" ? "Video call" : "Audio call"} · {selected.date} · {selected.time}</p><p>{currency(selected.price)} · {selected.status}</p>{selected.message && <p>{selected.message}</p>}{selected.status === "pending" && <div className="modal-actions"><button className="plain" disabled={actingOn === selected._id} onClick={() => decide(selected, "declined")}>Decline</button><button className="dark" disabled={actingOn === selected._id} onClick={() => decide(selected, "accepted")}>Accept</button></div>}</section></div>}
    </div>
  );
}
