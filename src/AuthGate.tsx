import { useState, type FormEvent } from "react";
import { t } from "./i18n";
import { AuthError, continueAsGuest, login, register } from "./auth";
import { setLanguage, useData } from "./store";

const errorText = (code: string) => {
  switch (code) {
    case "invalid_credentials": return t("Wrong email or password.");
    case "email_taken": return t("That email is already registered. Try signing in.");
    case "invalid_email": return t("Enter a valid email address.");
    case "password_too_short": return t("Password needs at least 8 characters.");
    case "too_many_attempts": return t("Too many attempts. Wait a few minutes and try again.");
    case "network": return t("Couldn’t reach the server. Check your connection and try again.");
    default: return t("Something went wrong. Try again.");
  }
};

export function LoginForm({ onDone }: { onDone?: () => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true); setError("");
    try { await login(email.trim(), password); onDone?.(); }
    catch (err) { setError(errorText(err instanceof AuthError ? err.code : "server_error")); }
    finally { setBusy(false); }
  };
  return (
    <form className="auth-form" onSubmit={submit}>
      <label>{t("Email")}
        <input type="email" required autoComplete="email" inputMode="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" />
      </label>
      <label>{t("Password")}
        <input type="password" required autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} />
      </label>
      {error && <p className="auth-error" role="alert">{error}</p>}
      <button type="submit" className="pill gold auth-submit" disabled={busy}>{busy ? t("Signing in…") : t("Sign in")}</button>
    </form>
  );
}

export function RegisterForm({ onDone }: { onDone?: () => void }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true); setError("");
    try { await register(name.trim(), email.trim(), password); onDone?.(); }
    catch (err) { setError(errorText(err instanceof AuthError ? err.code : "server_error")); }
    finally { setBusy(false); }
  };
  return (
    <form className="auth-form" onSubmit={submit}>
      <label>{t("Name (optional)")}
        <input type="text" autoComplete="name" maxLength={60} value={name} onChange={e => setName(e.target.value)} />
      </label>
      <label>{t("Email")}
        <input type="email" required autoComplete="email" inputMode="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" />
      </label>
      <label>{t("Password")}
        <input type="password" required autoComplete="new-password" minLength={8} value={password} onChange={e => setPassword(e.target.value)} />
      </label>
      <p className="auth-note">{t("Use at least 8 characters. There is no password recovery — keep it safe.")}</p>
      {error && <p className="auth-error" role="alert">{error}</p>}
      <button type="submit" className="pill gold auth-submit" disabled={busy}>{busy ? t("Creating account…") : t("Create account")}</button>
    </form>
  );
}

export default function AuthGate() {
  const { language } = useData();
  const [view, setView] = useState<"gate" | "login" | "register">("gate");
  return (
    <div className="auth-screen">
      <div className="auth-lang">
        <button type="button" className={"pill" + (language === "en" ? " gold" : "")} onClick={() => setLanguage("en")}>English</button>
        <button type="button" className={"pill" + (language === "ar" ? " gold" : "")} onClick={() => setLanguage("ar")}>العربية</button>
      </div>
      <div className="auth-card">
        <div className="auth-logo" aria-hidden="true">
          <svg width="34" height="34" viewBox="0 0 24 24" fill="currentColor"><path d="M15 2a10 10 0 1 0 7 15A8 8 0 0 1 15 2z" /></svg>
          <span>FABLE</span>
        </div>
        {view === "gate" && <>
          <h1>{t("Welcome to FABLE")}</h1>
          <p className="auth-note">{t("Sign in to keep your lists, ratings and runs saved — even if you reinstall or switch devices.")}</p>
          <div className="auth-actions">
            <button type="button" className="pill gold" onClick={() => setView("login")}>{t("Sign in")}</button>
            <button type="button" className="pill" onClick={() => setView("register")}>{t("Create account")}</button>
            <button type="button" className="pill auth-guest" onClick={continueAsGuest}>{t("Continue as guest")}</button>
          </div>
          <p className="auth-note">{t("Guest mode saves your data on this device only. Sign in any time to back it up on the server.")}</p>
        </>}
        {view === "login" && <>
          <button type="button" className="auth-back" onClick={() => setView("gate")}>‹ {t("Back")}</button>
          <h1>{t("Welcome back")}</h1>
          <LoginForm />
          <p className="auth-note">{t("New here? Create an account")} <button type="button" className="auth-link" onClick={() => setView("register")}>{t("Create account")}</button></p>
        </>}
        {view === "register" && <>
          <button type="button" className="auth-back" onClick={() => setView("gate")}>‹ {t("Back")}</button>
          <h1>{t("Create your account")}</h1>
          <RegisterForm />
          <p className="auth-note">{t("Already have an account? Sign in")} <button type="button" className="auth-link" onClick={() => setView("login")}>{t("Sign in")}</button></p>
        </>}
      </div>
    </div>
  );
}
