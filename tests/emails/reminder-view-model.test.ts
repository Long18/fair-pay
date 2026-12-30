import { describe, expect, it } from "vitest";

import {
  buildReminderViewModel,
  formatAsOf,
  formatMoneyMinor,
  formatReminderPlainText,
  initialsOf,
  maskEmail,
  reminderFixtures,
} from "@fairpay/emails";

function fixture(id: string) {
  const found = reminderFixtures.find((item) => item.id === id);
  if (!found) throw new Error(`missing fixture ${id}`);
  return buildReminderViewModel(found.input);
}

describe("reminder view model", () => {
  it("formats the as-of stamp in Asia/Ho_Chi_Minh regardless of server timezone", () => {
    expect(formatAsOf(new Date("2026-10-30T04:00:00.000Z"))).toEqual({ label: "11:00 30/10", year: "2026" });
    expect(formatAsOf(new Date("2026-12-31T17:30:00.000Z"))).toEqual({ label: "00:30 01/01", year: "2027" });
  });

  it("keeps a non-breaking space between amount and currency symbol", () => {
    expect(formatMoneyMinor(850000, "VND")).toBe("850.000\u00a0₫");
  });

  it("gives each person their own block and link when there are two", () => {
    const vm = fixture("F5");
    expect(vm.blocks).toHaveLength(2);
    expect(vm.rows).toEqual([]);
    expect(vm.intro).toBe("Chào An, bạn còn 500.000\u00a0₫ cần trả. Mỗi người là một lần chuyển riêng.");
  });

  it("shows the biggest debt as a block and the others as rows from three people on", () => {
    const vm = fixture("F2");
    expect(vm.status).toBe("ok");
    expect([...vm.blocks, ...vm.rows].map((line) => [line.name, line.amountLabel, line.what])).toEqual([
      ["Minh Tuấn", "350.000\u00a0₫", "Lẩu tối thứ Sáu, Vé xem phim"],
      ["Lan Anh", "250.000\u00a0₫", "Sân cầu lông"],
      ["Quang Huy", "250.000\u00a0₫", "Tiền điện tháng 10"],
    ]);
    expect(vm.blocks).toHaveLength(1);
    expect(vm.blocks[0]).toMatchObject({
      href: `https://long-pay.vercel.app/debts/${vm.blocks[0].key}?src=email_reminder`,
      ctaLabel: "Xem và trả Minh Tuấn",
      pictureUrl: "https://long-pay.vercel.app/api/og/pair?a=A&b=MT",
    });
    expect(vm.subject).toBe("Bạn còn khoản cần trả cho 3 người");
    expect(vm.preheader).toBe("Minh Tuấn, Lan Anh và 1 người khác · Tính đến 11:00 30/10");
    expect(vm.intro).toBe("Chào An, bạn còn 850.000\u00a0₫ cần trả cho 3 người. Mỗi người là một lần chuyển riêng.");
    expect(vm.warnings).toEqual([]);
  });

  it("names people in the subject, without amounts", () => {
    expect(fixture("F1").subject).toBe("Bạn còn khoản cần trả cho Minh Tuấn");
    expect(fixture("F1").intro).toBe("Chào An, bạn còn một khoản cần trả.");
    expect(fixture("F5").subject).toBe("Bạn còn khoản cần trả cho Long và Long");
  });

  it("shows the top 5 and an overflow link while counts use everyone", () => {
    const vm = fixture("F4");
    expect(vm.blocks.length + vm.rows.length).toBe(5);
    expect(vm.counterpartyCount).toBe(7);
    expect(vm.overflow).toEqual({
      label: "và 2 người khác, xem đủ trong FairPay",
      href: "https://long-pay.vercel.app/?src=email_reminder",
    });
    expect(vm.totalLabel).toBe("1.200.000\u00a0₫");
    // Not a user id, so there is no debt page to open
    expect(vm.blocks[0].href).toBe("https://long-pay.vercel.app/?src=email_reminder");
  });

  it("masks emails only to disambiguate duplicate or missing names", () => {
    expect(maskEmail("long.a@gmail.com")).toBe("l***@gmail.com");
    expect(fixture("F5").blocks.map((line) => line.what)).toEqual([
      "Chuyến Đà Nẵng 2026 · l***@gmail.com",
      "Chuyến Đà Nẵng 2026 · l***@yahoo.com",
    ]);
    expect(fixture("F10").blocks.map((line) => line.name)).toEqual(["Minh Tuấn", "l***@gmail.com"]);
  });

  it("falls back to at most two group names when the snapshot has no expenses", () => {
    expect(fixture("F6").blocks[0].what).toBe("Chuyến Đà Nẵng 2026, Chi phí sinh hoạt Q2 +1 nhóm");
  });

  it("lists three expenses and counts the rest", () => {
    const transactions = ["A", "B", "C", "D", "E"].map((description) => ({ description, amount: 10 }));
    const vm = buildReminderViewModel({
      recipient: { hasAccount: true },
      context: { debtBreakdown: [{ counterpartyName: "Long", amount: 50, transactions }] },
    });
    expect(vm.blocks[0].what).toBe("A, B, C và 2 khoản khác");

    // The snapshot names the first few and says how many there are
    const many = buildReminderViewModel({
      recipient: { hasAccount: false },
      context: { debtBreakdown: [{ counterpartyName: "Long", amount: 120, transactions, transactionCount: 12 }] },
    });
    expect(many.blocks[0].what).toBe("A, B, C và 9 khoản khác");
    expect(many.subject).toBe("Long đã chia 12 khoản chi với bạn");
  });

  it("tells a guest who shared with them and sends them to sign up", () => {
    const input = reminderFixtures.find((item) => item.id === "F1")!.input;
    const vm = buildReminderViewModel({ ...input, recipient: { name: "An", hasAccount: false } });
    expect(vm.variant).toBe("guest");
    expect(vm.subject).toBe("Minh Tuấn đã chia 2 khoản chi với bạn");
    expect(vm.intro).toBe("Chào An, Minh Tuấn dùng FairPay để chia tiền và đã ghi phần của bạn.");
    expect(vm.blocks[0]).toMatchObject({ href: "https://long-pay.vercel.app/register?src=email_reminder", ctaLabel: "Xem 2 khoản này" });
    expect(vm.footer.join()).toContain("Nếu không quen Minh Tuấn");
    expect(fixture("F7").subject).toBe("3 người đã chia 4 khoản chi với bạn");
  });

  it("does not ask again for money already reported as paid", () => {
    const vm = fixture("F13");
    expect(vm.blocks.map((line) => line.name)).toEqual(["Lan Anh"]);
    expect(vm.subject).toBe("Bạn còn khoản cần trả cho Lan Anh");
    expect(vm.waitingNotes).toEqual([
      "Bạn đã báo trả Minh Tuấn 350.000\u00a0₫. Khoản này đang chờ Minh Tuấn xác nhận, bạn không cần trả lại.",
    ]);
    expect(vm.warnings).toEqual([]);

    const { input } = reminderFixtures.find((item) => item.id === "F13")!;
    const onlyMinh = { ...input, context: { ...input.context, totalAmount: 350000, debtBreakdown: input.context.debtBreakdown!.slice(0, 1) } };
    expect(buildReminderViewModel(onlyMinh)).toMatchObject({ status: "skip", reason: "waiting" });

    const part = buildReminderViewModel({ ...onlyMinh, waitingClaims: [{ ...input.waitingClaims![0], amount: 200000, items: input.waitingClaims![0].items.slice(0, 1) }] });
    expect(part.blocks[0]).toMatchObject({ amountLabel: "150.000\u00a0₫", what: "Vé xem phim" });
  });

  it("puts nothing but two letters in the picture", () => {
    expect([initialsOf("Nguyễn Văn Đức"), initialsOf("an"), initialsOf("l***@gmail.com"), initialsOf("")]).toEqual(["NĐ", "A", "L", ""]);
  });

  it("falls back to the notification time when computed_at is missing", () => {
    expect(fixture("F8").asOfLabel).toBe("20:30 29/10");
  });

  it("skips multi-currency and empty snapshots", () => {
    expect(fixture("F9")).toMatchObject({ status: "skip", reason: "multi_currency" });
    expect(buildReminderViewModel({ recipient: { hasAccount: true }, context: {} })).toMatchObject({
      status: "skip",
      reason: "zero_total",
    });
  });

  it("warns when the snapshot total disagrees with the lines", () => {
    const vm = fixture("F12");
    expect(vm.totalAmountMinor).toBe(850000);
    expect(vm.warnings).toEqual([{ type: "total_mismatch", snapshotMinor: 900000, computedMinor: 850000 }]);
  });

  it("renders the plain text in the same order as the blocks and rows", () => {
    const link = (index: number) => {
      const vm = fixture("F2");
      return [...vm.blocks, ...vm.rows][index].href;
    };
    expect(formatReminderPlainText(fixture("F2"))).toBe(
      [
        "Chào An, bạn còn 850.000\u00a0₫ cần trả cho 3 người. Mỗi người là một lần chuyển riêng.",
        "",
        "Minh Tuấn: 350.000\u00a0₫ (Lẩu tối thứ Sáu, Vé xem phim)",
        `Xem và trả Minh Tuấn: ${link(0)}`,
        "",
        "Lan Anh: 250.000\u00a0₫ (Sân cầu lông)",
        `Xem và trả Lan Anh: ${link(1)}`,
        "",
        "Quang Huy: 250.000\u00a0₫ (Tiền điện tháng 10)",
        `Xem và trả Quang Huy: ${link(2)}`,
        "",
        "Số tiền tính lúc 11:00 30/10. Vừa trả xong thì bạn bỏ qua thư này.",
        "Tắt email nhắc: Cài đặt, Thông báo.",
      ].join("\n"),
    );
    expect(formatReminderPlainText(fixture("F13"))).toContain("\nBạn đã báo trả Minh Tuấn");
  });
});
