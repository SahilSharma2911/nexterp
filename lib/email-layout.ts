// Branded HTML for every email the CRM sends (pure — no I/O). Table layout and
// inline styles so it renders the same in Gmail, Outlook and phone mail apps;
// the plain-text body still goes alongside. Colours follow the app theme
// (primary = cobalt #1a55d8).

const BRAND = "#1a55d8";
const INK = "#111827";
const TEXT = "#374151";
const MUTED = "#6b7280";
const LINE = "#e5e7eb";
const PAGE = "#f3f4f6";
const SOFT = "#f8fafc";
const FONT = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

export type EmailLayout = {
  /** Short label above the title, e.g. "Booking confirmed". */
  eyebrow?: string;
  title?: string;
  /** Plain text; blank lines split paragraphs. */
  body: string;
  /** Key facts shown in a box under the message. Empty values are dropped. */
  details?: [label: string, value: string | null | undefined][];
  cta?: { label: string; url: string };
  /** Dealership the message is sent on behalf of. */
  dealer?: string | null;
  /** Small print under the footer, e.g. why they're getting this. */
  footnote?: string;
  /** Absolute app URL; enables the logo image (else a text wordmark). */
  origin?: string | null;
  /** Inbox preview line; defaults to the start of the body. */
  preheader?: string;
};

export const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

/** Plain text → paragraphs; bare links become clickable. */
function paragraphs(text: string): string {
  return text
    .trim()
    .split(/\n\s*\n/)
    .map((p) => {
      const html = esc(p.trim())
        .replace(/\n/g, "<br>")
        .replace(/(https?:\/\/[^\s<]+)/g, `<a href="$1" style="color:${BRAND};text-decoration:underline;word-break:break-all;">$1</a>`);
      return `<p style="margin:0 0 16px;font:400 15px/1.6 ${FONT};color:${TEXT};">${html}</p>`;
    })
    .join("");
}

export function renderEmailHtml(e: EmailLayout): string {
  const origin = e.origin?.replace(/\/$/, "") || null;
  const logo = origin
    ? `<img src="${esc(origin)}/brand/seeka-logo.png" alt="Seeka" height="32" style="display:block;height:32px;width:auto;border:0;">`
    : `<span style="font:800 24px/1 ${FONT};letter-spacing:-0.5px;color:${BRAND};">Seeka</span>`;
  const rows = (e.details ?? []).filter(([, v]) => v != null && String(v).trim() !== "");
  const details = rows.length
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 24px;background:${SOFT};border:1px solid ${LINE};border-radius:10px;border-collapse:separate;">
        ${rows
          .map(
            ([k, v], i) => `<tr>
          <td style="padding:12px 16px;${i ? `border-top:1px solid ${LINE};` : ""}font:400 13px/1.4 ${FONT};color:${MUTED};width:40%;vertical-align:top;">${esc(k)}</td>
          <td style="padding:12px 16px;${i ? `border-top:1px solid ${LINE};` : ""}font:600 14px/1.4 ${FONT};color:${INK};vertical-align:top;">${esc(String(v))}</td>
        </tr>`,
          )
          .join("")}
      </table>`
    : "";
  const cta = e.cta
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:4px 0 24px;"><tr><td style="border-radius:8px;background:${BRAND};">
        <a href="${esc(e.cta.url)}" style="display:inline-block;padding:12px 22px;font:600 15px/1 ${FONT};color:#ffffff;text-decoration:none;border-radius:8px;">${esc(e.cta.label)}</a>
      </td></tr></table>`
    : "";
  const pre = (e.preheader ?? e.body).replace(/\s+/g, " ").slice(0, 140);

  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(e.title ?? e.eyebrow ?? "Seeka Motors")}</title></head>
<body style="margin:0;padding:0;background:${PAGE};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${esc(pre)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${PAGE};">
  <tr><td align="center" style="padding:32px 16px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border:1px solid ${LINE};border-radius:12px;border-collapse:separate;overflow:hidden;">
      <tr><td style="height:4px;background:${BRAND};font-size:0;line-height:0;">&nbsp;</td></tr>
      <tr><td style="padding:24px 32px 8px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
          <td style="vertical-align:middle;">${logo}</td>
          ${e.dealer ? `<td align="right" style="vertical-align:middle;font:500 13px/1.4 ${FONT};color:${MUTED};">${esc(e.dealer)}</td>` : ""}
        </tr></table>
      </td></tr>
      <tr><td style="padding:24px 32px 8px;">
        ${e.eyebrow ? `<p style="margin:0 0 8px;font:600 12px/1 ${FONT};letter-spacing:0.6px;text-transform:uppercase;color:${BRAND};">${esc(e.eyebrow)}</p>` : ""}
        ${e.title ? `<h1 style="margin:0 0 20px;font:700 22px/1.3 ${FONT};color:${INK};">${esc(e.title)}</h1>` : ""}
        ${paragraphs(e.body)}
        ${details}
        ${cta}
      </td></tr>
      <tr><td style="padding:20px 32px 28px;border-top:1px solid ${LINE};">
        <p style="margin:0 0 6px;font:400 13px/1.5 ${FONT};color:${MUTED};">Questions? Just reply to this email${e.dealer ? ` or call ${esc(e.dealer)}` : ""}.</p>
        ${e.footnote ? `<p style="margin:0 0 6px;font:400 12px/1.5 ${FONT};color:${MUTED};">${esc(e.footnote)}</p>` : ""}
        <p style="margin:0;font:400 12px/1.5 ${FONT};color:${MUTED};">&copy; Seeka Motors</p>
      </td></tr>
    </table>
  </td></tr>
</table>
</body></html>`;
}

/** Per-event heading and the facts worth a glance, from the event's data. */
export const EVENT_EMAIL: Record<string, (d: Record<string, string | undefined>) => Pick<EmailLayout, "eyebrow" | "title" | "details">> = {
  TEST_DRIVE_CONFIRMED: (d) => ({ eyebrow: "Test drive confirmed", title: "Your test drive is booked", details: [["Model", d.model], ["Date & time", d.when], ["Dealer", d.dealer]] }),
  TEST_DRIVE_REMINDER: (d) => ({ eyebrow: "Test drive reminder", title: "See you soon for your test drive", details: [["Model", d.model], ["Date & time", d.when], ["Dealer", d.dealer]] }),
  BOOKING_CONFIRMED: (d) => ({ eyebrow: "Booking confirmed", title: "Your booking is confirmed", details: [["Booking no.", d.ref], ["Model", d.model], ["Dealer", d.dealer]] }),
  LOAN_APPROVED: (d) => ({ eyebrow: "Loan approved", title: "Your loan is approved", details: [["Booking no.", d.ref], ["Model", d.model], ["Financier", d.financier]] }),
  READY_FOR_HANDOVER: (d) => ({ eyebrow: "Ready for handover", title: "Your Seeka is ready", details: [["Booking no.", d.ref], ["Model", d.model], ["Dealer", d.dealer]] }),
  DELIVERY_COMPLETED: (d) => ({ eyebrow: "Delivered", title: "Welcome to the Seeka family", details: [["Model", d.model], ["Dealer", d.dealer]] }),
  COMPLAINT_REGISTERED: (d) => ({ eyebrow: "Support ticket", title: "We've received your request", details: [["Ticket no.", d.ref], ["About", d.subject], ["We'll resolve it by", d.due]] }),
  TICKET_NEEDS_INFO: (d) => ({ eyebrow: "Support ticket", title: "We need a little more from you", details: [["Ticket no.", d.ref], ["What we need", d.needed]] }),
  COMPLAINT_RESOLVED: (d) => ({ eyebrow: "Support ticket resolved", title: "Your ticket is resolved", details: [["Ticket no.", d.ref], ["Resolution", d.resolution]] }),
};

export const CONSENT_NOTE = "You're receiving this because you agreed to updates from Seeka Motors and your dealer.";
