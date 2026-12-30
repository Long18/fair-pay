import type { ReactNode } from "react";
import { Body, Container, Img, Link, Section, Text } from "react-email";
import { EmailDocument } from "./components/fairpay-shell";
import { sampleReminderInput } from "./fixtures";
import { buildReminderViewModel } from "./reminder-view-model";
import { FONT_STACK, REMINDER_COLORS as colors } from "./tokens";
import type { DebtReminderEmailInput, ReminderViewModel, ReminderViewModelLine } from "./types";

export function DebtReminderEmail(input: DebtReminderEmailInput) {
  return <DebtReminderEmailView vm={buildReminderViewModel(input)} />;
}

const text = (size: number, line: number, color = colors.text) => ({ margin: 0, fontSize: `${size}px`, lineHeight: `${line}px`, color });

function Card({ marker, padding, children }: { marker: string; padding?: string; children: ReactNode }) {
  return (
    <Section
      data-email-block={marker}
      style={{ background: colors.card, border: `1px solid ${colors.border}`, borderRadius: "16px", borderCollapse: "separate", overflow: "hidden", marginBottom: "14px" }}
    >
      <div style={{ padding }}>{children}</div>
    </Section>
  );
}

function PersonBlock({ line }: { line: ReminderViewModelLine }) {
  return (
    <Card marker="person">
      {/* With images off the mail app shows the alt text in this style */}
      <Img
        src={line.pictureUrl}
        alt={line.pictureAlt}
        width="558"
        style={{ display: "block", width: "100%", maxWidth: "100%", height: "auto", background: colors.page, ...text(13, 20, colors.secondary) }}
      />
      <div style={{ padding: "14px 20px 20px" }}>
        <Text style={text(14, 20, colors.secondary)}>{line.owedLabel}</Text>
        <Text style={{ ...text(32, 40), fontWeight: 800 }}>{line.amountLabel}</Text>
        {line.what ? <Text style={{ ...text(14, 20, colors.secondary), marginTop: "2px" }}>{line.what}</Text> : null}
        <Link
          href={line.href}
          style={{
            display: "block",
            marginTop: "16px",
            padding: "15px 20px",
            borderRadius: "12px",
            background: colors.brand,
            color: "#ffffff",
            fontSize: "16px",
            lineHeight: "20px",
            fontWeight: 700,
            textAlign: "center",
            textDecoration: "none",
          }}
        >
          {line.ctaLabel}
        </Link>
      </div>
    </Card>
  );
}

function PersonRow({ line, cta, first }: { line: ReminderViewModelLine; cta: string; first: boolean }) {
  const cell = { padding: "13px 0", borderTop: first ? undefined : `1px solid ${colors.row}` };
  return (
    <tr>
      <td style={{ ...cell, paddingRight: "12px" }}>
        <div style={{ ...text(15, 21), fontWeight: 700 }}>{line.name}</div>
        {line.what ? <div style={text(13, 18, colors.secondary)}>{line.what}</div> : null}
      </td>
      <td align="right" style={{ ...cell, whiteSpace: "nowrap" }}>
        <div style={{ ...text(15, 21), fontWeight: 700 }}>{line.amountLabel}</div>
        <Link href={line.href} style={{ display: "inline-block", padding: "6px 0", color: colors.brand, fontSize: "14px", fontWeight: 700 }}>
          {cta}
        </Link>
      </td>
    </tr>
  );
}

export function DebtReminderEmailView({ vm }: { vm: ReminderViewModel }) {
  return (
    <EmailDocument title={vm.subject} previewText={vm.preheader}>
      <Body lang="vi" style={{ margin: 0, padding: 0, background: colors.page, fontFamily: FONT_STACK, color: colors.text }}>
        <Section data-email-shell="fairpay-reminder" style={{ width: "100%", background: colors.page, padding: "20px 12px 40px" }}>
          <Container style={{ width: "100%", maxWidth: "560px" }}>
            <table role="presentation" cellPadding={0} cellSpacing={0} style={{ margin: "0 8px" }}>
              <tbody>
                <tr>
                  <td style={{ paddingRight: "8px" }}>
                    <Img src={vm.logoUrl} alt="" width="26" height="26" />
                  </td>
                  <td data-email-block="wordmark" style={{ ...text(16, 26), fontWeight: 700 }}>FairPay</td>
                </tr>
              </tbody>
            </table>
            <Text data-email-block="intro" style={{ ...text(16, 24), margin: "14px 8px 18px" }}>{vm.intro}</Text>

            {vm.blocks.map((line) => <PersonBlock key={line.key} line={line} />)}

            {vm.rows.length ? (
              <Card marker="person-rows" padding="4px 20px">
                <table width="100%" role="presentation" cellPadding={0} cellSpacing={0}>
                  <tbody>
                    {vm.rows.map((line, index) => <PersonRow key={line.key} line={line} cta={vm.rowCta} first={index === 0} />)}
                    {vm.overflow ? (
                      <tr>
                        <td colSpan={2} style={{ padding: "13px 0", borderTop: `1px solid ${colors.row}` }}>
                          <Link href={vm.overflow.href} style={{ color: colors.brand, fontSize: "14px", fontWeight: 700 }}>{vm.overflow.label}</Link>
                        </td>
                      </tr>
                    ) : null}
                  </tbody>
                </table>
              </Card>
            ) : null}

            {vm.waitingNotes.map((note) => (
              <Text
                key={note}
                data-email-block="waiting"
                style={{ ...text(14, 21), margin: "0 0 14px", padding: "14px 18px", background: colors.waiting, border: `1px dashed ${colors.waitingBorder}`, borderRadius: "12px" }}
              >
                {note}
              </Text>
            ))}

            <Section data-email-block="footer" style={{ marginTop: "18px" }}>
              {vm.footer.map((line) => (
                <Text key={line} style={{ ...text(13, 20, colors.secondary), margin: "0 8px" }}>{line}</Text>
              ))}
            </Section>
          </Container>
        </Section>
      </Body>
    </EmailDocument>
  );
}

DebtReminderEmail.PreviewProps = sampleReminderInput;
