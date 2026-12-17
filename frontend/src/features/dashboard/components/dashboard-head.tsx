import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { AppLink } from "@/features/shell";
import { greeting } from "@/features/dashboard/texts";
import { formatLongDate } from "@/lib/format";

type DashboardHeadProps = {
  username: string;
  now: Date;
  /** Shows the link to today's cash summary. */
  cashSummary: boolean;
};

export function DashboardHead({ username, now, cashSummary }: DashboardHeadProps) {
  return (
    <PageHeader
      title={`${greeting(now)}, ${username}`}
      description={formatLongDate(now)}
      actions={
        cashSummary && (
          <Button asChild variant="ghost">
            <AppLink href="/cash-summary">Cuadre de hoy</AppLink>
          </Button>
        )
      }
    />
  );
}
