/* eslint-disable @typescript-eslint/no-explicit-any */
'use client';

import * as React from 'react';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

interface Column<T> {
  header: string;
  accessor: (item: T) => React.ReactNode;
  sortKey?: string;
}

interface DataTableProps<T> {
  columns: Column<T>[];
  data: T[];
  isLoading?: boolean;
  emptyStateText?: string;
}

export function DataTable({
  columns,
  data,
  isLoading = false,
  emptyStateText = 'No data available.'
}: DataTableProps<any>) {
  if (isLoading) {
    return (
      <div className="w-full border border-border rounded-xl bg-card overflow-hidden">
        <div className="p-4 space-y-3">
          <div className="h-6 w-1/4 bg-muted animate-pulse rounded-md" />
          <div className="h-10 w-full bg-muted/60 animate-pulse rounded-md" />
          <div className="h-10 w-full bg-muted/30 animate-pulse rounded-md" />
          <div className="h-10 w-full bg-muted/30 animate-pulse rounded-md" />
        </div>
      </div>
    );
  }

  if (data.length === 0) {
    return (
      <div className="w-full border border-dashed border-border/80 rounded-xl bg-card p-12 text-center flex flex-col items-center justify-center gap-3">
        <p className="text-sm font-semibold text-muted-foreground">{emptyStateText}</p>
      </div>
    );
  }

  return (
    <div className="w-full border border-border rounded-xl bg-card overflow-x-auto shadow-xs">
      <Table>
        <TableHeader className="bg-muted/15">
          <TableRow>
            {columns.map((col, idx) => (
              <TableHead key={idx} className="font-bold text-xs uppercase text-muted-foreground tracking-wider py-4">
                {col.header}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {data.map((row, rowIdx) => (
            <TableRow key={rowIdx} className="hover:bg-muted/10 transition-colors">
              {columns.map((col, colIdx) => (
                <TableCell key={colIdx} className="py-4 text-xs font-medium text-foreground">
                  {col.accessor(row)}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
