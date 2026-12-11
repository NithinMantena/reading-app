// Placeholder; the public site is built in src/public/.
import { useEffect, useState } from "react";
import { fetchSite } from "./api";
import type { PublicSite } from "./types";

export default function PublicApp() {
  const [site, setSite] = useState<PublicSite | null>(null);
  useEffect(() => {
    void fetchSite().then(setSite).catch(() => setSite(null));
  }, []);
  return (
    <main className="content">
      <h1>{site?.profile.name ?? "Nithin's Notes"}</h1>
      <p>{site?.profile.tagline}</p>
      <p><a href={`${import.meta.env.BASE_URL}desk`}>Desk</a></p>
    </main>
  );
}
