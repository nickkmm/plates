import { LandingRedirect } from "@/features/shell";

// "/" sends the user to their first permitted screen, or says they have none.
export default function HomePage() {
  return <LandingRedirect />;
}
