// Harmless decoys for people poking at the API. None of these paths exist for real, nothing
// here touches the database, and nothing runs on the visitor's machine: each trap answers
// with a joke, an ASCII-art nightstand and a flag, and writes one line to the function log.
import { ApiError, CORS_HEADERS } from "./http.ts";

/** The fake token planted in the site's decoy .env file and handed out by the fake admin login. */
export const HONEYTOKEN_PREFIX = "rap_n1ce_try";
export const HONEYTOKEN = "rap_n1ce_try_th1s_1s_a_h0neyp0t";

const NIGHTSTAND = String.raw`
        _________________________
       |  ___________________   |
       | |  THE NIGHTSTAND   |  |     "I cannot live without books."
       | |  is closed for    |  |                 Thomas Jefferson
       | |  break-ins.       |  |
       | |___________________|  |     "I cannot live without root."
       |   _______    _______   |                 You, apparently
       |  |  ( o )|  |( o )  |  |
       |__|_______|__|_______|__|
          ||                ||
          ||                ||
`;

interface Trap {
  pattern: RegExp;
  flag: string;
  joke: string;
  json?: () => unknown;
}

const TRAPS: Trap[] = [
  {
    pattern: /^\/(?:v1\/)?admin\/login\/?$/i,
    flag: "FLAG{nightstand_admin_login_lol}",
    joke: "Login successful! Just kidding. But here, have a token, you earned it.",
    json: () => ({ ok: true, token: `${HONEYTOKEN}_admin`, note: "Totally real admin token. Go on, try it." }),
  },
  {
    pattern: /^\/(?:v1\/)?(?:admin|administrator|root|superuser|owner|sudo)(?:\/.*)?$/i,
    flag: "FLAG{nightstand_no_admins_only_readers}",
    joke: "There is no admin panel. There is only a person who reads too many books about insurance.",
  },
  {
    pattern: /^\/(?:v1\/)?(?:\.env(?:\..*)?|env|config\.json|secrets?(?:\/.*)?|credentials|\.git(?:\/.*)?|\.aws(?:\/.*)?|server-status)$/i,
    flag: "FLAG{nightstand_secrets_are_in_the_books}",
    joke: "The only secrets here are in chapter 7, and you have to read chapters 1 to 6 first.",
  },
  {
    pattern: /^\/(?:v1\/)?(?:wp-login\.php|wp-admin(?:\/.*)?|xmlrpc\.php|phpmyadmin(?:\/.*)?|pma(?:\/.*)?|cgi-bin(?:\/.*)?|.*\.php)$/i,
    flag: "FLAG{nightstand_this_is_not_wordpress}",
    joke: "This is not WordPress. It is a list of books. The plugins are called 'chapters'.",
  },
  {
    pattern: /^\/(?:v1\/)?(?:sql|query|exec|eval|shell|cmd|command|console|debug|graphql|users?|accounts|tokens|api-keys?|keys|backup|dump|db)(?:\/.*)?$/i,
    flag: "FLAG{nightstand_drop_table_bookmarks}",
    joke: "Little Bobby Tables was here once. He got a library card instead.",
  },
];

function logTrap(kind: string, req: Request, path: string) {
  console.warn(JSON.stringify({ trap: kind, method: req.method, path: path.slice(0, 200), ua: (req.headers.get("user-agent") ?? "").slice(0, 160), at: new Date().toISOString() }));
}

function trapText(trap: { flag: string; joke: string }): string {
  return `${NIGHTSTAND}\n  ${trap.joke}\n\n  ${trap.flag}\n\n  Every request to this address has been written down in the guest book.\n  If you're doing a real security review, open an issue on the repo instead. Happy reading!\n`;
}

/** A joke response when `path` is one of the decoys, otherwise null. Only used for paths no real route matches. */
export function trapFor(path: string, req: Request): Response | null {
  const trap = TRAPS.find((t) => t.pattern.test(path));
  if (!trap) return null;
  logTrap(trap.flag, req, path);
  if (trap.json && req.method === "POST") {
    return new Response(JSON.stringify(trap.json()), { status: 200, headers: { "content-type": "application/json; charset=utf-8", ...CORS_HEADERS } });
  }
  return new Response(trapText(trap), { status: 418, headers: { "content-type": "text/plain; charset=utf-8", "x-flag": trap.flag, ...CORS_HEADERS } });
}

/** The error a request with the decoy token gets. */
export function honeytokenError(req: Request): ApiError {
  logTrap("honeytoken", req, new URL(req.url).pathname);
  return new ApiError(418, "nice_try", "That token came from a decoy file. You found the honeypot, not the keys.", {
    flag: "FLAG{nightstand_honeypot_tastes_sweet}",
    art: NIGHTSTAND,
    advice: "Have you tried reading a book instead? Chip War is excellent.",
  });
}
