import { useState, type FormEvent } from "react";
import { ArrowLeft, Eye, EyeOff, KeyRound, Loader2, LogIn, User } from "lucide-react";

/** Demo staff login. Client-side only: it gates the host screen for the demo, it is NOT real security. */
export const DEMO_USER = "host";
export const DEMO_PASS = "marigold";
export const isStaff = () => sessionStorage.getItem("mgl-staff") === "1";
export const logout = () => { sessionStorage.removeItem("mgl-staff"); location.href = "/"; };

export default function StaffLogin() {
  const [user, setUser] = useState("");
  const [pass, setPass] = useState("");
  const [show, setShow] = useState(false);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setErr("");
    if (!user.trim() || !pass) return setErr("Enter your username and password.");
    setBusy(true);
    setTimeout(() => {
      if (user.trim().toLowerCase() === DEMO_USER && pass === DEMO_PASS) {
        sessionStorage.setItem("mgl-staff", "1");
        location.href = "/staff";
      } else { setErr("Wrong username or password."); setBusy(false); }
    }, 400);
  };

  return (
    <div className="guest-page grid min-h-screen place-items-center px-5 py-10 text-[#fbf3e4]">
      <div className="relative w-full max-w-md">
        <div className="marigold-bloom" aria-hidden />
        <a href="/" className="relative mb-6 inline-flex items-center gap-1.5 text-sm text-[#e9dcc5]/70 hover:text-[#f5b83d]"><ArrowLeft className="size-4" /> Back to booking</a>
        <form onSubmit={submit} noValidate className="relative rounded-3xl border border-[#f5b83d]/20 bg-[#1f1410]/85 p-7 shadow-2xl shadow-black/40 backdrop-blur">
          <p className="text-xs font-semibold uppercase tracking-[0.3em] text-[#f5b83d]">Staff only</p>
          <h1 className="mt-2 font-serif text-4xl leading-tight">Marigold <span className="italic text-[#f5b83d]">Lounge</span></h1>
          <p className="mt-1 text-sm text-[#e9dcc5]/70">Sign in to the host stand — floor plan, bookings, walk-ins and bills.</p>

          <label className="mt-6 block text-sm font-medium">Username
            <span className="relative mt-1.5 block">
              <User className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#f5b83d]/70" />
              <input autoFocus value={user} onChange={(e) => setUser(e.target.value)} autoComplete="username" className="guest-input w-full" style={{ paddingLeft: "2.4rem" }} placeholder="host" />
            </span>
          </label>
          <label className="mt-4 block text-sm font-medium">Password
            <span className="relative mt-1.5 block">
              <KeyRound className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#f5b83d]/70" />
              <input type={show ? "text" : "password"} value={pass} onChange={(e) => setPass(e.target.value)} autoComplete="current-password" className="guest-input w-full" style={{ paddingLeft: "2.4rem", paddingRight: "2.6rem" }} placeholder="••••••••" />
              <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? "Hide password" : "Show password"} className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-[#e9dcc5]/60 hover:text-[#f5b83d]">
                {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </span>
          </label>

          {err && <p role="alert" className="mt-4 rounded-xl border border-red-400/30 bg-red-500/10 px-3 py-2 text-sm text-red-200">{err}</p>}
          <button disabled={busy} className="mt-6 flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#f5b83d] to-[#e8892b] py-3.5 font-bold text-[#2a1708] shadow-xl shadow-[#e8892b]/25 transition hover:brightness-110 disabled:opacity-60">
            {busy ? <Loader2 className="size-5 animate-spin" /> : <LogIn className="size-5" />} Sign in
          </button>
          <p className="mt-4 rounded-xl border border-[#f5b83d]/20 bg-[#f5b83d]/5 px-3 py-2 text-center text-xs text-[#f8d58a]">
            Demo login — username <b>{DEMO_USER}</b> · password <b>{DEMO_PASS}</b>
          </p>
        </form>
      </div>
    </div>
  );
}
