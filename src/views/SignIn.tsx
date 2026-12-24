import { useLocation } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider";
import { RETURN_KEY } from "../auth/returnTo";
import { sitePreview } from "../public/api";
import { Logo } from "../public/components/Logo";

export function SignIn() {
  const { status, signIn, signOut, error, user } = useAuth();
  const location = useLocation();
  const start = () => {
    // Come back to the page that asked for sign-in (for example a link from the public site).
    try {
      if (location.pathname.startsWith("/desk/")) sessionStorage.setItem(RETURN_KEY, location.pathname + location.search);
    } catch {
      // Private mode: sign-in still works, it just lands on the desk home.
    }
    void signIn();
  };
  return (
    <main className="content">
      <div className="signin">
        <Logo size={72} style={{ color: "var(--ink)" }} />
        <h1>Nithin's desk</h1>
        <p className="muted">The private side of Nithin's Nightstand: the full wishlist, notes, reviews in progress and daily readings. Only the owner can sign in.</p>
        {status === "unconfigured" && sitePreview && <div className="notice">The desk is closed in this private preview, so nothing here can change the real library.</div>}
        {status === "unconfigured" && !sitePreview && (
          <div className="notice" style={{ textAlign: "left" }}>
            <b>Not configured yet.</b> Set <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code> (repository variables for the Pages build, or a local <code>.env</code>), then rebuild. See <code>docs/DEPLOY.md</code>.
          </div>
        )}
        {status === "signed_out" && (
          <button className="btn primary" onClick={start}>Sign in with GitHub</button>
        )}
        {status === "not_owner" && (
          <>
            <div className="notice error" style={{ textAlign: "left" }}>
              Signed in as <b>{String(user?.user_metadata?.user_name ?? user?.email ?? "unknown")}</b>, but this app is private to its owner. The source code is public; the reading data is not.
            </div>
            <button className="btn" onClick={() => void signOut()}>Sign out</button>
          </>
        )}
        {error && <p className="small" style={{ color: "var(--red)" }}>{error}</p>}
        <p className="small muted" style={{ marginTop: "2rem" }}>
          <a href={import.meta.env.BASE_URL}>Visit the public site</a> · Source: <a href="https://github.com/NithinMantena/reading-app">github.com/NithinMantena/reading-app</a>
        </p>
      </div>
    </main>
  );
}
