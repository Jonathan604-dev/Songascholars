"use client";

import * as React from "react";
import {
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
  type VisibilityState,
} from "@tanstack/react-table";
import {
  ArrowUpDown,
  Columns3,
  Download,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { SearchInput } from "@/components/shared/SearchInput";
import { PagePagination } from "@/components/shared/PagePagination";
import { EmptyState, ErrorState, LoadingState } from "@/components/shared/States";
import { exportToCsv, type CsvColumn } from "@/lib/utils/csv";
import { useDemoStore } from "@/lib/store/demo-store";
import { useLanguage } from "@/lib/i18n/useLanguage";
import { cn } from "@/lib/utils/cn";

export interface DataTableProps<TData> {
  data: TData[];
  columns: ColumnDef<TData, unknown>[];
  searchPlaceholder?: string;
  /** Turn off when the page already has its own search box. */
  enableSearch?: boolean;
  enableSelection?: boolean;
  enableColumnVisibility?: boolean;
  csvExport?: {
    moduleName: string;
    columns: CsvColumn<TData>[];
  };
  toolbarExtra?: React.ReactNode;
  rowActions?: (row: TData) => React.ReactNode;
  renderMobileCard?: (row: TData) => React.ReactNode;
  isLoading?: boolean;
  errorMessage?: string;
  onRetry?: () => void;
  emptyTitle?: string;
  emptyDescription?: string;
  initialPageSize?: number;
  compact?: boolean;
  onSelectionChange?: (rows: TData[]) => void;
}

export function DataTable<TData>({
  data,
  columns,
  searchPlaceholder = "Search",
  enableSearch = true,
  enableSelection = false,
  enableColumnVisibility = true,
  csvExport,
  toolbarExtra,
  rowActions,
  renderMobileCard,
  isLoading,
  errorMessage,
  onRetry,
  emptyTitle = "No records found",
  emptyDescription = "Try adjusting your search or filters.",
  initialPageSize,
  compact = false,
  onSelectionChange,
}: DataTableProps<TData>) {
  const { t } = useLanguage();
  const configuredPageSize = useDemoStore(
    (s) => s.db.platformSettings.defaultPageSize
  );
  const resolvedPageSize = initialPageSize ?? (configuredPageSize || 10);
  const [sorting, setSorting] = React.useState<SortingState>([]);
  const [globalFilter, setGlobalFilter] = React.useState("");
  const [columnVisibility, setColumnVisibility] =
    React.useState<VisibilityState>({});
  const [rowSelection, setRowSelection] = React.useState<Record<string, boolean>>(
    {}
  );

  const enhancedColumns = React.useMemo(() => {
    const list: ColumnDef<TData, unknown>[] = [];
    if (enableSelection) {
      list.push({
        id: "_select",
        header: ({ table }) => (
          <Checkbox
            aria-label="Select all rows on page"
            checked={table.getIsAllPageRowsSelected()}
            onCheckedChange={(v) => table.toggleAllPageRowsSelected(Boolean(v))}
          />
        ),
        cell: ({ row }) => (
          <Checkbox
            aria-label="Select row"
            checked={row.getIsSelected()}
            onCheckedChange={(v) => row.toggleSelected(Boolean(v))}
          />
        ),
        enableSorting: false,
        enableHiding: false,
      });
    }
    list.push(...columns);
    if (rowActions) {
      list.push({
        id: "_actions",
        header: () => <span className="sr-only">Actions</span>,
        cell: ({ row }) => (
          <div className="flex justify-end">{rowActions(row.original)}</div>
        ),
        enableSorting: false,
        enableHiding: false,
      });
    }
    return list;
  }, [columns, enableSelection, rowActions]);

  const table = useReactTable({
    data,
    columns: enhancedColumns,
    state: {
      sorting,
      globalFilter,
      columnVisibility,
      rowSelection,
    },
    initialState: {
      pagination: { pageIndex: 0, pageSize: resolvedPageSize },
    },
    onSortingChange: setSorting,
    onGlobalFilterChange: setGlobalFilter,
    onColumnVisibilityChange: setColumnVisibility,
    onRowSelectionChange: setRowSelection,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
  });

  React.useEffect(() => {
    if (!onSelectionChange) return;
    const selected = table
      .getSelectedRowModel()
      .rows.map((r) => r.original);
    onSelectionChange(selected);
  }, [rowSelection, onSelectionChange, table]);

  if (isLoading) {
    return <LoadingState variant="table" rows={6} />;
  }

  if (errorMessage) {
    return <ErrorState message={errorMessage} onRetry={onRetry} />;
  }

  const rows = table.getRowModel().rows;
  const totalFiltered = table.getFilteredRowModel().rows.length;
  const { pageIndex, pageSize } = table.getState().pagination;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          {enableSearch && (
            <SearchInput
              value={globalFilter}
              onChange={(v) => {
                setGlobalFilter(v);
                table.setPageIndex(0);
              }}
              placeholder={searchPlaceholder}
            />
          )}
          {toolbarExtra}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {enableColumnVisibility && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button type="button" variant="outline" size="sm">
                  <Columns3 className="h-4 w-4" />
                  <span>Columns</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {table
                  .getAllColumns()
                  .filter((col) => col.getCanHide())
                  .map((col) => (
                    <DropdownMenuItem
                      key={col.id}
                      onSelect={(e) => {
                        e.preventDefault();
                        col.toggleVisibility(!col.getIsVisible());
                      }}
                    >
                      <Checkbox checked={col.getIsVisible()} aria-hidden="true" />
                      <span className="capitalize">
                        {typeof col.columnDef.header === "string"
                          ? col.columnDef.header
                          : col.id}
                      </span>
                    </DropdownMenuItem>
                  ))}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
          {csvExport && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() =>
                exportToCsv(
                  csvExport.moduleName,
                  table.getFilteredRowModel().rows.map((r) => r.original),
                  csvExport.columns
                )
              }
            >
              <Download className="h-4 w-4" />
              <span>Download list</span>
            </Button>
          )}
        </div>
      </div>

      {rows.length === 0 ? (
        <EmptyState title={emptyTitle} description={emptyDescription} />
      ) : (
        <>
          {/* Mobile card view (<768px) */}
          <div className="space-y-3 md:hidden">
            {rows.map((row) =>
              renderMobileCard ? (
                <div key={row.id}>{renderMobileCard(row.original)}</div>
              ) : (
                <div
                  key={row.id}
                  className="rounded-[12px] border border-[#E5E7EB] bg-white p-4 shadow-sm space-y-2"
                >
                  {row.getVisibleCells().map((cell) => {
                    if (cell.column.id === "_select") return null;
                    if (cell.column.id === "_actions") {
                      return (
                        <div key={cell.id} className="pt-2 border-t border-[#E5E7EB]">
                          {flexRender(
                            cell.column.columnDef.cell,
                            cell.getContext()
                          )}
                        </div>
                      );
                    }
                    const headerText =
                      typeof cell.column.columnDef.header === "string"
                        ? cell.column.columnDef.header
                        : cell.column.id;
                    return (
                      <div
                        key={cell.id}
                        className="flex items-start justify-between gap-2 text-sm"
                      >
                        <span className="font-bold text-[#64748B]">
                          {t(headerText)}
                        </span>
                        <span className="text-right text-[#1E293B]">
                          {flexRender(
                            cell.column.columnDef.cell,
                            cell.getContext()
                          )}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )
            )}
          </div>

          {/* Desktop / Tablet Table (>=768px) */}
          <div className="hidden md:block rounded-[12px] border border-[#E5E7EB] bg-white shadow-sm overflow-hidden">
            <Table>
              <TableHeader>
                {table.getHeaderGroups().map((headerGroup) => (
                  <TableRow key={headerGroup.id}>
                    {headerGroup.headers.map((header) => {
                      const canSort = header.column.getCanSort();
                      const name = header.column.columnDef.header;
                      const headerContent =
                        typeof name === "string" ? t(name) : flexRender(name, header.getContext());
                      return (
                        <TableHead key={header.id}>
                          {header.isPlaceholder ? null : canSort ? (
                            <button
                              type="button"
                              onClick={header.column.getToggleSortingHandler()}
                              className="inline-flex items-center gap-1 font-bold text-[#14265B] hover:text-[#1F3A7A] cursor-pointer"
                            >
                              {headerContent}
                              <ArrowUpDown className="h-3.5 w-3.5 text-[#64748B]" />
                            </button>
                          ) : (
                            headerContent
                          )}
                        </TableHead>
                      );
                    })}
                  </TableRow>
                ))}
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow
                    key={row.id}
                    data-state={row.getIsSelected() ? "selected" : undefined}
                  >
                    {row.getVisibleCells().map((cell) => (
                      <TableCell
                        key={cell.id}
                        className={cn(compact ? "py-2" : "py-3")}
                      >
                        {flexRender(
                          cell.column.columnDef.cell,
                          cell.getContext()
                        )}
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <PagePagination
            page={pageIndex + 1}
            pageSize={pageSize}
            total={totalFiltered}
            onPageChange={(p) => table.setPageIndex(p - 1)}
            onPageSizeChange={(size) => table.setPageSize(size)}
          />
        </>
      )}
    </div>
  );
}
