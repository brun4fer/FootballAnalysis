import { redirect } from "next/navigation";

export default function HomePage({ searchParams }: { searchParams: { area?: string } }) {
  // Statistics is the operational entry point for Goals Scored.
  const area = searchParams.area;
  redirect(area === "our-team" || area === "opponent-teams" ? `/teams?area=${area}` : "/teams");
}
