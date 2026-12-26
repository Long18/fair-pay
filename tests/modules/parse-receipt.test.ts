import { describe, expect, it } from "vitest";
import { parseReceipt } from "@/modules/expenses/utils/parse-receipt";

const today = new Date(2026, 11, 26);

describe("parseReceipt", () => {
  it("reads the final total, date and shop from a Vietnamese receipt", () => {
    const text = [
      "QUÁN BÚN CHẢ HƯƠNG LIÊN",
      "ĐC: 24 Lê Văn Hưu - 0912345678",
      "HÓA ĐƠN THANH TOÁN",
      "Ngày: 25/12/2026 19:30",
      "Bún chả  2  60.000  120.000",
      "Tạm tính: 180.000",
      "Giảm giá: 20.000",
      "Tổng cộng: 160.000 đ",
      "Tiền khách đưa: 200.000",
      "Tiền thừa: 40.000",
    ].join("\n");
    expect(parseReceipt(text, today)).toEqual({
      amount: 160000,
      date: "2026-12-25",
      merchant: "QUÁN BÚN CHẢ HƯƠNG LIÊN",
    });
  });

  it("reads an amount on the line below the label, and English totals", () => {
    expect(parseReceipt("CAFE\nThành tiền\n85,000", today).amount).toBe(85000);
    expect(parseReceipt("SHOP\nSubtotal 90,000\nTotal 99,000.00", today).amount).toBe(99000);
  });

  it("leaves out what it cannot read instead of guessing", () => {
    expect(parseReceipt("", today)).toEqual({ amount: undefined, date: undefined, merchant: undefined });
    expect(parseReceipt("Quán\nPhở 50.000\n32/13/2026", today)).toMatchObject({ amount: undefined, date: undefined });
    // A date after today is a misread digit
    expect(parseReceipt("Quán\n26/12/2027", today).date).toBeUndefined();
  });
});
