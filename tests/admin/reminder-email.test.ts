import { describe, expect, it } from "vitest";

import { reminderFixtures } from "@fairpay/emails";
import { buildReminderEmailPreview } from "@/modules/admin/email/reminder-email";

const F2 = reminderFixtures.find((fixture) => fixture.id === "F2")!.input;

describe("admin reminder email helpers", () => {
  it("renders one block, then rows, each with its own link", async () => {
    const preview = await buildReminderEmailPreview(F2);

    expect(preview.subject).toBe("Bạn còn khoản cần trả cho 3 người");
    expect(preview.html).toContain('data-email-shell="fairpay-reminder"');
    expect(preview.html.match(/data-email-block="person"/g)).toHaveLength(1);
    expect(preview.html).toContain('data-email-block="person-rows"');
    expect(preview.html).toContain("Tiền điện tháng 10");
    expect(preview.html.match(/vercel\.app\/debts\/[0-9a-f-]{36}\?src=email_reminder/g)).toHaveLength(3);
    expect(preview.html).not.toContain("/balances");
    expect(preview.html).not.toContain("/groups/");
  });

  it("still says who and how much with images off", async () => {
    const preview = await buildReminderEmailPreview(F2);
    expect(preview.html).toContain('alt="Tờ giấy rách đôi: khoản bạn còn nợ Minh Tuấn"');
    // The picture address carries initials only
    const pictures = preview.html.match(/src="[^"]*\/api\/og\/pair[^"]*"/g);
    expect(pictures).toEqual(['src="https://long-pay.vercel.app/api/og/pair?a=A&amp;b=MT"']);
  });

  it("escapes user-controlled names", async () => {
    const preview = await buildReminderEmailPreview({
      recipient: { name: "<script>alert(1)</script>", hasAccount: true },
      context: {
        debtBreakdown: [{ counterpartyKey: "x", counterpartyName: "<img src=x>", amount: 1000, currency: "VND" }],
      },
    });

    expect(preview.html).not.toContain("<script>");
    expect(preview.html).not.toContain("<img src=x>");
    expect(preview.html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(preview.html).toContain("&lt;img src=x&gt;");
  });

  it("sends guests to sign up", async () => {
    const preview = await buildReminderEmailPreview(reminderFixtures.find((fixture) => fixture.id === "F3")!.input);

    expect(preview.subject).toBe("3 người đã chia 4 khoản chi với bạn");
    expect(preview.html).toContain("https://long-pay.vercel.app/register?src=email_reminder");
    expect(preview.html).not.toContain("/debts/");
    expect(preview.text).toContain("Bạn chưa có tài khoản.");
  });

  it("renders the overflow line after the top 5", async () => {
    const preview = await buildReminderEmailPreview(reminderFixtures.find((fixture) => fixture.id === "F4")!.input);
    expect(preview.html).toContain("và 2 người khác, xem đủ trong FairPay");
    expect(preview.html).not.toContain("Gia Huy");
  });
});
