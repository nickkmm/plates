import { Button } from "@/components/ui/button";
import { AppLink, type NavItem } from "@/features/shell";

/** The one link of a user whose screens have nothing to show on Inicio. */
export function FirstScreenLink({ screen }: { screen: NavItem }) {
  return (
    <Button asChild variant="primary" className="self-start">
      <AppLink href={screen.href}>{`Ir a ${screen.label}`}</AppLink>
    </Button>
  );
}
