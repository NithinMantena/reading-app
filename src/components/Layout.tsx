import { NavLink, Link, Outlet } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider";
import { publicHome } from "../desk/publicLinks";
import { Logo } from "../public/components/Logo";
import { RankBadge } from "../desk/RankBadge";

// The desk has two halves: managing my own reading, and running the public site.
const mine = [
  { to: "/desk", label: "Today", end: true },
  { to: "/desk/library", label: "Library" },
  { to: "/desk/queue", label: "Reading queue" },
  { to: "/desk/wishlist", label: "Wishlist" },
  { to: "/desk/discover", label: "Discover" },
  { to: "/desk/rank", label: "Rank my books" },
  { to: "/desk/ask", label: "Ask" },
  { to: "/desk/tidy", label: "Tidy" },
  { to: "/desk/preferences", label: "Preferences" },
];

const publicSite = [
  { to: "/desk/public", label: "Overview", end: true },
  { to: "/desk/public/reviews", label: "Reviews" },
  { to: "/desk/public/featured", label: "Featured" },
  { to: "/desk/journal", label: "Journal" },
  { to: "/desk/public/shows", label: "What shows" },
  { to: "/desk/public/settings", label: "Settings" },
];

const cls = ({ isActive }: { isActive: boolean }) => (isActive ? "active" : "");

export function Layout() {
  const { user, signOut } = useAuth();
  const avatar = (user?.user_metadata?.avatar_url as string | undefined) ?? undefined;
  const name = (user?.user_metadata?.user_name as string | undefined) ?? user?.email ?? "";
  return (
    <>
      <header className="app-header">
        <div className="inner">
          <Link to="/desk" className="brand" aria-label="Desk home">
            <Logo size={26} /> Desk
          </Link>
          <div className="user-menu">
            {avatar && <img className="avatar" src={avatar} alt="" />}
            <span className="small muted">{name}</span>
            <button className="btn ghost sm" onClick={() => void signOut()}>Sign out</button>
          </div>
        </div>
        <nav className="inner desk-nav" aria-label="Desk">
          <div className="nav-group" role="group" aria-labelledby="nav-mine">
            <span className="nav-label" id="nav-mine">My reading</span>
            <div className="nav">
              {mine.map((l) => <NavLink key={l.to} to={l.to} end={l.end} className={cls}>{l.label}{l.to === "/desk/rank" && <RankBadge />}</NavLink>)}
            </div>
          </div>
          <div className="nav-group public" role="group" aria-labelledby="nav-public">
            <span className="nav-label" id="nav-public">Public site</span>
            <div className="nav">
              {publicSite.map((l) => <NavLink key={l.to} to={l.to} end={l.end} className={cls}>{l.label}</NavLink>)}
              <a href={publicHome} target="_blank" rel="noreferrer" className="nav-out">View site ↗</a>
            </div>
          </div>
        </nav>
      </header>
      <main className="content">
        <Outlet />
      </main>
    </>
  );
}
