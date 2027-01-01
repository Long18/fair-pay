import { renderHook } from "@testing-library/react";
import { expect, it } from "vitest";
import { useHaptics } from "../use-haptics";

it("keeps the same functions between renders", () => {
  const { result, rerender } = renderHook(() => useHaptics());
  const first = result.current;
  rerender();
  expect(result.current).toBe(first);
});
