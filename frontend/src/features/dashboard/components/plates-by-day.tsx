"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PlatesChart } from "@/features/dashboard/components/plates-chart";
import type { PlatesDay } from "@/features/dashboard/schemas";
import { formatDate, formatNumber } from "@/lib/format";

/** The plates registered on each of the last days, as a chart or as a table. */
export function PlatesByDay({ days }: { days: readonly PlatesDay[] }) {
  const [asTable, setAsTable] = useState(false);
  return (
    <div className="flex flex-col items-start gap-3">
      {asTable ? (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Fecha</TableHead>
              <TableHead className="text-right">Placas</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {days.map(({ date, count }) => (
              <TableRow key={date}>
                <TableCell>{formatDate(date)}</TableCell>
                <TableCell className="text-right tabular-nums">{formatNumber(count)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : (
        <div className="w-full">
          <PlatesChart days={days} />
        </div>
      )}
      <Button variant="ghost" onClick={() => setAsTable(!asTable)}>
        {asTable ? "Ver gráfico" : "Ver como tabla"}
      </Button>
    </div>
  );
}
