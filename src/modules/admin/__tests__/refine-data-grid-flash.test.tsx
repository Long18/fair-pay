import { render } from "@testing-library/react";
import { getCoreRowModel, useReactTable } from "@tanstack/react-table";
import { beforeEach, expect, it, vi } from "vitest";

import { RefineDataGrid } from "../pages/admin-transactions/refine-data-grid";

type Row = { id: string; amount: number };

const columns = [{ id: "amount", accessorKey: "amount", header: "Amount" }];
const animate = vi.fn();

function Grid({ data }: { data: Row[] }) {
  const reactTable = useReactTable({ data, columns, getCoreRowModel: getCoreRowModel() });
  const table = { reactTable, refineCore: { tableQuery: { isLoading: false, isPlaceholderData: false }, pageSize: 25 } };
  return <RefineDataGrid<Row> table={table as never} />;
}

beforeEach(() => {
  animate.mockClear();
  HTMLElement.prototype.animate = animate;
});

it("flashes only the row whose content changed", () => {
  const { rerender } = render(<Grid data={[{ id: "a", amount: 1 }, { id: "b", amount: 2 }]} />);
  expect(animate).not.toHaveBeenCalled();

  rerender(<Grid data={[{ id: "a", amount: 1 }, { id: "b", amount: 3 }]} />);
  expect(animate).toHaveBeenCalledTimes(1);
  expect((animate.mock.instances[0] as unknown as HTMLElement).textContent).toBe("3");
});

it("does not flash rows that arrive with a new page", () => {
  const { rerender } = render(<Grid data={[{ id: "a", amount: 1 }]} />);
  rerender(<Grid data={[{ id: "c", amount: 9 }]} />);
  expect(animate).not.toHaveBeenCalled();
});
