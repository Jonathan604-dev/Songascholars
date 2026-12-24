import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { CalendarView } from "@/components/shared/CalendarView";

it("opens every item of a busy day", () => {
  const now = new Date();
  const date = [now.getFullYear(), now.getMonth() + 1, now.getDate()]
    .map((n) => String(n).padStart(2, "0"))
    .join("-");
  const onSelectItem = vi.fn();
  const items = ["One", "Two", "Three"].map((title) => ({ id: title, title, date }));
  render(<CalendarView items={items} onSelectItem={onSelectItem} />);
  expect(screen.queryByText("Three")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "+1 more" }));
  fireEvent.click(screen.getByText("Three"));
  expect(onSelectItem).toHaveBeenCalledWith(items[2]);
  fireEvent.click(screen.getByRole("button", { name: "Show less" }));
  expect(screen.queryByText("Three")).toBeNull();
});
