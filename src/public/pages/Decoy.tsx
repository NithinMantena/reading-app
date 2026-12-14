// Joke pages for people poking at the usual admin and config paths. Plain text only: no network
// calls, no tracking, nothing real behind them. The flags are souvenirs, not secrets.
import { useEffect } from "react";
import { Link, useLocation } from "react-router-dom";

/** Top-level paths that only get visited by scanners and the curious. None clash with real routes. */
export const DECOY_PATHS = ["/admin", "/wp-admin", "/wp-login.php", "/login.php", "/phpmyadmin", "/.env", "/config", "/dashboard"] as const;

const JOKES: Record<string, { joke: string; flag: string }> = {
  "/admin": { joke: "The only admin here is the librarian, who has already shushed you.", flag: "FLAG{nightstand_admin_is_just_a_bookmark}" },
  "/wp-admin": { joke: "This is a bookshelf, not a WordPress. The only plugins here are reading lamps.", flag: "FLAG{nightstand_wp_stands_for_well_paged}" },
  "/wp-login.php": { joke: "No PHP was harmed in the making of this site. There is none to log in to.", flag: "FLAG{nightstand_php_means_please_have_paperbacks}" },
  "/login.php": { joke: "The password is: read more books. (It isn't. There's no login here.)", flag: "FLAG{nightstand_login_by_library_card_only}" },
  "/phpmyadmin": { joke: "The database is in another castle. This one only has books.", flag: "FLAG{nightstand_my_admin_is_a_dust_jacket}" },
  "/.env": { joke: "Our environment variables are: a comfy chair, a warm lamp and a cup of tea.", flag: "FLAG{nightstand_env_is_cozy}" },
  "/config": { joke: "Configuration: one bookmark, slightly bent. Please don't touch.", flag: "FLAG{nightstand_config_is_dog_eared}" },
  "/dashboard": { joke: "The only dashboard here tracks pages read, and you're not helping.", flag: "FLAG{nightstand_dashboard_is_a_reading_log}" },
};

const ART = String.raw`
         _______
        /       \
       /  ~~~~~  \        ACCESS DENIED
      /___________\       (nice try :)
           | |
     ______| |______________________
    |  ____  ____  ____  ____       |
    | |B   ||O   ||O   ||K   |  zZ  |
    | |____||____||____||____|      |
    |_______________________________|
    |        ______________         |
    |       |______o_______|        |
    |_______________________________|
      ||                         ||
`;

export default function Decoy() {
  const { pathname } = useLocation();
  const top = `/${pathname.split("/").filter(Boolean)[0] ?? ""}`;
  const { joke, flag } = JOKES[top] ?? JOKES["/admin"];

  useEffect(() => {
    const before = document.title;
    document.title = "Access denied (nice try) · Nithin's Nightstand";
    return () => {
      document.title = before;
    };
  }, []);

  return (
    <div className="nn">
      <main id="nn-main" className="nn-main">
        <div className="nn-wrap nn-state nn-lost nn-decoy">
          <p className="nn-lost__num" aria-hidden="true">
            403
          </p>
          <h1 className="nn-state__title">Access denied. Nice try, though.</h1>
          <pre className="nn-decoy__art" aria-hidden="true">
            {ART}
          </pre>
          <p className="nn-state__text">{joke}</p>
          <p className="nn-state__text">
            Here is a souvenir for your trouble: <code className="nn-decoy__flag">{flag}</code>
          </p>
          <p className="nn-lost__links">
            <Link to="/" className="nn-btn">
              Read some reviews instead
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
