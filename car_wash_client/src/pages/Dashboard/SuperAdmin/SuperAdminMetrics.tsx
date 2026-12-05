import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";

export type SuperAdminMetric = {
  label: string;
  value: ReactNode;
  detail: string;
  Icon: LucideIcon;
};

const SuperAdminMetrics = ({ metrics }: { metrics: SuperAdminMetric[] }) => (
  <section
    aria-label="Page summary"
    className="grid gap-3 sm:grid-cols-3 xl:grid-cols-6"
  >
    {metrics.map(({ label, value, detail, Icon }) => (
      <Card key={label}>
        <CardContent className="flex min-h-28 items-start justify-between gap-2 p-4">
          <div className="min-w-0">
            <p className="truncate text-xs font-medium text-slate-500">{label}</p>
            <p className="mt-2 truncate text-xl font-bold text-slate-900">
              {value}
            </p>
            <p className="mt-1 truncate text-xs text-slate-500">{detail}</p>
          </div>
          <Icon className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
        </CardContent>
      </Card>
    ))}
  </section>
);

export default SuperAdminMetrics;
