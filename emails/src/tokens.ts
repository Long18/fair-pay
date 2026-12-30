/** Neutral palette; brand is FairPay sky-600 so white CTA text keeps AA contrast. */
export const TRANSACTIONAL_COLORS = {
  page: "#f4f7fb",
  border: "#e2e8f0",
  text: "#0f172a",
  secondary: "#64748b",
  brand: "#0284c7",
};

/** Ink and paper of the app and of the shared link pictures. */
export const REMINDER_COLORS = {
  page: "#EDF2F1",
  card: "#ffffff",
  border: "#CFDAD7",
  row: "#E1E9E7",
  text: "#17302E",
  secondary: "#506461",
  brand: "#00716F",
  waiting: "#FFF6DF",
  waitingBorder: "#C99B2E",
};

export const FONT_STACK = "Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif";

export const TRANSACTIONAL_RESPONSIVE_CSS = `
@media only screen and (max-width: 640px) {
  .email-shell { padding: 10px 6px !important; }
  .email-card-tx { padding: 16px !important; border-radius: 12px !important; }
  .cta-link { display: block !important; width: 100% !important; box-sizing: border-box !important; text-align: center !important; }
}`;
