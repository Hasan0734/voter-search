import VoterApp from "@/components/VoterApp";

/**
 * Home page (server shell). The interactive app is a client component
 * because everything — PDF parsing, IndexedDB, search — runs in the
 * browser. Add server features later as app/api/* routes; see README.
 */
export default function HomePage() {
  return <VoterApp />;
}
