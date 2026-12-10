import { OverstoryLanding } from "@/components/canopy/OverstoryLanding";
import { pageMeta } from "@/lib/site";

export const metadata = pageMeta("home");

export default function HomePage() {
  return <OverstoryLanding />;
}
