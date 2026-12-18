import { useEffect } from "react";
import { NavLink, Link, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider";
import { publicHome } from "../desk/publicLinks";
import { Logo } from "../public/components/Logo";
import { RankBadge } from "../desk/RankBadge";
import { MoreMenu, type MenuLink } from "./MoreMenu";
import { QuickJump } from "./QuickJump";
import { browserStore, clearAllDrafts, draftKeys } from "../lib/drafts";

// One row of main places. Articles, Discover and Public site fold into More on a phone, so
// the bar fits without scrolling sideways; everything else that's used less lives under More.
const cls = ({ isActive }: { isActive: boolean }) => (isActive ? "active" : "");

const more: MenuLink[] = [
  { to: "/desk/queue", label: "Articles", narrowOnly: true },
  { to: "/desk/discover", label: "Discover", narrowOnly: true },
  { to: "/desk/public", label: "Public site", narrowOnly: true },
  { to: "/desk/journal", label: "Journal" },
  { to: "/desk/ask", label: "Ask" },
  { to: "/desk/tidy", label: "Tidy" },
  { to: "/desk/preferences", label: "Preferences", end: true },
  { to: "/desk/preferences#ai-models", label: "AI models" },
  { to: publicHome, label: "View public site", external: true },
];

// Inside the public-site half, its pages get their own row.
const publicSite = [
  { to: "/desk/public", label: "Overview", end: true },
  { to: "/desk/public/reviews", label: "Reviews" },
  { to: "/desk/public/featured", label: "Featured" },
  { to: "/desk/journal", label: "Journal" },
  { to: "/desk/public/shows", label: "What shows" },
  { to: "/desk/public/settings", label: "Settings" },
];

const inPublicSite = (path: string) => path === "/desk/public" || path.startsWith("/desk/public/") || path === "/desk/journal" || path.startsWith("/desk/journal/");

/** Follow #fragment links (AI models), waiting a moment for the section to load. */
function useScrollToHash() {
  const { hash, pathname } = useLocation();
  useEffect(() => {
    if (!hash) return;
    const id = decodeURIComponent(hash.slice(1));
    let tries = 0;
    let t: number | undefined;
    const look = () => {
      const el = document.getElementById(id);
      if (el) el.scrollIntoView({ block: "start" });
      else if (tries++ < 30) t = window.setTimeout(look, 100);
    };
    look();
    return () => window.clearTimeout(t);
  }, [hash, pathname]);
}

export function Layout() {
  const { user, signOut } = useAuth();
  const { pathname } = useLocation();
  const avatar = (user?.user_metadata?.avatar_url as string | undefined) ?? undefined;
  const name = (user?.user_metadata?.user_name as string | undefined) ?? user?.email ?? "";
  const publicArea = inPublicSite(pathname);
  useScrollToHash();

  const doSignOut = () => {
    // Unsaved drafts hold private text: they go with the session, but not without asking.
    const store = browserStore();
    const n = draftKeys(store).length;
    if (n > 0 && !window.confirm(`${n === 1 ? "An unsaved draft is" : `${n} unsaved drafts are`} kept on this device. Sign out and delete ${n === 1 ? "it" : "them"}?`)) return;
    clearAllDrafts(store);
    void signOut();
  };

  return (
    <>
      <header className="app-header">
        <div className="inner">
          <Link to="/desk" className="brand" aria-label="Desk home">
            <Logo size={26} /> Desk
          </Link>
          <QuickJump />
          <div className="user-menu">
            {avatar && <img className="avatar" src={avatar} alt="" />}
            <span className="small muted user-name">{name}</span>
            <button className="btn ghost sm" onClick={doSignOut}>Sign out</button>
          </div>
        </div>
        <nav className="inner desk-nav" aria-label="Desk">
          <ul className="nav">
            <li><NavLink to="/desk" end className={cls}>Today</NavLink></li>
            <li><NavLink to="/desk/library" className={cls}>Library</NavLink></li>
            <li><NavLink to="/desk/wishlist" className={cls}>Wishlist</NavLink></li>
            <li className="wide-only"><NavLink to="/desk/queue" className={cls}>Articles</NavLink></li>
            <li className="wide-only"><NavLink to="/desk/discover" className={cls}>Discover</NavLink></li>
            <li>
              <NavLink to="/desk/rank" className={cls}>Rank<RankBadge /></NavLink>
            </li>
            <li className="wide-only"><Link to="/desk/public" className={`nav-public${publicArea ? " active" : ""}`} aria-current={publicArea ? "true" : undefined}>Public site</Link></li>
            <li><MoreMenu links={more} /></li>
          </ul>
        </nav>
      </header>
      {/* Not part of the sticky header, so on a phone it scrolls away with the page. */}
      {publicArea && (
        <nav className="public-nav" aria-label="Public site">
          <ul className="nav">
            {publicSite.map((l) => <li key={l.to}><NavLink to={l.to} end={l.end} className={cls}>{l.label}</NavLink></li>)}
            <li><a href={publicHome} target="_blank" rel="noreferrer" className="nav-out">View site ↗</a></li>
          </ul>
        </nav>
      )}
      <main className="content">
        <Outlet />
      </main>
    </>
  );
}
