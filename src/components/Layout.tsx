import { NavLink, Link, Outlet } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider";
import { publicHome } from "../desk/publicLinks";

const links = [
  { to: "/desk", label: "Desk", end: true },
  { to: "/desk/library", label: "Library" },
  { to: "/desk/wishlist", label: "Wishlist" },
  { to: "/desk/journal", label: "Journal" },
  { to: "/desk/ask", label: "Ask" },
  { to: "/desk/tidy", label: "Tidy" },
  { to: "/desk/discover", label: "Discover" },
  { to: "/desk/queue", label: "Reading queue" },
  { to: "/desk/preferences", label: "Preferences" },
];

export function Layout() {
  const { user, signOut } = useAuth();
  const avatar = (user?.user_metadata?.avatar_url as string | undefined) ?? undefined;
  const name = (user?.user_metadata?.user_name as string | undefined) ?? user?.email ?? "";
  return (
    <>
      <header className="app-header">
        <div className="inner">
          <Link to="/desk" className="brand" aria-label="Reading home">
            <span aria-hidden>📖</span> Desk
          </Link>
          <nav className="nav" aria-label="Main">
            {links.map((l) => (
              <NavLink key={l.to} to={l.to} end={l.end} className={({ isActive }) => (isActive ? "active" : "")}>
                {l.label}
              </NavLink>
            ))}
            <a href={publicHome} target="_blank" rel="noreferrer">Public site ↗</a>
          </nav>
          <div className="user-menu">
            {avatar && <img className="avatar" src={avatar} alt="" />}
            <span className="small muted">{name}</span>
            <button className="btn ghost sm" onClick={() => void signOut()}>Sign out</button>
          </div>
        </div>
      </header>
      <main className="content">
        <Outlet />
      </main>
    </>
  );
}
