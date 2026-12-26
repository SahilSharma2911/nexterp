// Customer-message templates (pure). Event templates fire automatically on a
// CRM event; custom templates are offered when a user sends a message. Each
// event has built-in text that CRM Settings can override (CrmMessageTemplate).

export type TemplateDef = { name: string; body: string; vars: string[] };

export const EVENT_TEMPLATES: Record<string, TemplateDef> = {
  TEST_DRIVE_CONFIRMED: {
    name: "Test drive confirmed",
    body: "Hi {{name}}, your Seeka {{model}} test drive is confirmed for {{when}}{{dealerAt}}. Reply to reschedule.",
    vars: ["name", "model", "when", "dealerAt"],
  },
  TEST_DRIVE_REMINDER: {
    name: "Test drive reminder",
    body: "Reminder: your Seeka {{model}} test drive is on {{when}}{{dealerAt}}. See you there!",
    vars: ["name", "model", "when", "dealerAt"],
  },
  BOOKING_CONFIRMED: {
    name: "Booking confirmed",
    body: "Hi {{name}}, your Seeka {{model}} booking {{ref}} is confirmed. We'll keep you posted on delivery.",
    vars: ["name", "model", "ref"],
  },
  LOAN_APPROVED: {
    name: "Loan approved",
    body: "Hi {{name}}, good news — your loan for the Seeka {{model}} (booking {{ref}}) has been approved by {{financier}}.",
    vars: ["name", "model", "ref", "financier"],
  },
  READY_FOR_HANDOVER: {
    name: "Ready for handover",
    body: "Hi {{name}}, your Seeka {{model}} is ready! Your dealer will call you to fix the handover. Booking {{ref}}.",
    vars: ["name", "model", "ref"],
  },
  DELIVERY_COMPLETED: {
    name: "Delivery completed",
    body: "Congratulations {{name}}! Your Seeka {{model}} has been delivered. Welcome to the Seeka family.",
    vars: ["name", "model"],
  },
  COMPLAINT_REGISTERED: {
    name: "Support ticket raised",
    body: "Hi {{name}}, we've raised support ticket {{ref}} ({{subject}}). Our team will resolve it by {{due}}.",
    vars: ["name", "ref", "subject", "due"],
  },
  TICKET_NEEDS_INFO: {
    name: "Support ticket — we need something from you",
    body: "Hi {{name}}, to move your support ticket {{ref}} forward we need: {{needed}}. Please reply or call us.",
    vars: ["name", "ref", "needed"],
  },
  COMPLAINT_RESOLVED: {
    name: "Support ticket resolved",
    body: "Hi {{name}}, your support ticket {{ref}} has been resolved: {{resolution}}. Reply if anything is still not right.",
    vars: ["name", "ref", "resolution"],
  },
};
export const EVENT_KEYS = Object.keys(EVENT_TEMPLATES);

/** Fill {{var}} placeholders; unknown ones become empty. */
export function renderTemplate(body: string, data: Record<string, string | null | undefined>): string {
  return body.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, k: string) => data[k] ?? "").replace(/\s{2,}/g, " ").trim();
}

/** Custom template keys are slugs: lowercase letters, digits, dashes. */
export function templateKey(name: string): string {
  return "custom-" + name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
}
