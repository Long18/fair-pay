import { describe, expect, it } from "vitest";
import { previewDtoFromOgMeta } from "./slack-unfurl-preview";

const expense = {
  kind: "expense" as const,
  id: "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
  canonicalShareUrl: "https://long-pay.vercel.app/share/expenses/a1b2c3d4-e5f6-7890-abcd-ef1234567890",
};

const group = {
  kind: "group" as const,
  id: "11111111-2222-3333-4444-555555555555",
  canonicalShareUrl: "https://long-pay.vercel.app/share/groups/11111111-2222-3333-4444-555555555555",
};

describe("previewDtoFromOgMeta", () => {
  it("reads the amount from the current expense card title", () => {
    const dto = previewDtoFromOgMeta(expense, {
      title: "Hotpot dinner · 860.000đ",
      description: "cả 4 người đã trả đủ · 02/01/2027",
    });
    expect(dto).toMatchObject({ kind: "expense", title: "Hotpot dinner", amount: 860000, currency: "VND", expenseDate: "02/01/2027" });
  });

  it("reads the group name and member count from the current group card", () => {
    const dto = previewDtoFromOgMeta(group, {
      title: "Nhóm Team lunch",
      description: "4 thành viên · Chia tiền chung trên FairPay",
    });
    expect(dto).toMatchObject({ kind: "group", title: "Team lunch", memberCount: 4 });
  });
});
