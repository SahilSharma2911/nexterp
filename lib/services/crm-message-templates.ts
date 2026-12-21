import { prisma } from "@/lib/prisma";
import { HttpError } from "@/lib/api-server";
import { recordAudit } from "@/lib/services/audit-log";
import { canConfigure, type CrmScope } from "@/lib/crm-access";
import { EVENT_KEYS, EVENT_TEMPLATES, templateKey } from "@/lib/crm-templates";
import type { MessageTemplate } from "@/modules/crm/settings/templates-schema";

// Customer-message templates (CRM Settings). Event templates override the
// built-in automatic messages; custom ones are picked when sending by hand.

export async function listMessageTemplates(): Promise<MessageTemplate[]> {
  const rows = await prisma.crmMessageTemplate.findMany({ orderBy: { name: "asc" } });
  const byKey = new Map(rows.map((r) => [r.key, r]));
  const events: MessageTemplate[] = EVENT_KEYS.map((key) => {
    const r = byKey.get(key);
    const def = EVENT_TEMPLATES[key];
    return {
      key, name: def.name, body: r?.body ?? def.body, defaultBody: def.body, vars: def.vars,
      active: r?.active ?? true, isEvent: true, customized: !!r, updatedBy: r?.updatedBy ?? null,
    };
  });
  const custom: MessageTemplate[] = rows
    .filter((r) => !r.isEvent)
    .map((r) => ({
      key: r.key, name: r.name, body: r.body, defaultBody: null, vars: ["name"], active: r.active,
      isEvent: false, customized: true, updatedBy: r.updatedBy,
    }));
  return [...events, ...custom];
}

export async function saveMessageTemplate(
  s: CrmScope,
  v: { key?: string | null; name: string; body: string; active: boolean },
) {
  if (!canConfigure(s)) throw new HttpError(403, "Only the central CRM team can edit message templates.");
  const body = v.body.trim();
  if (body.length < 5) throw new HttpError(422, "Write the message text.");
  const isEvent = !!v.key && EVENT_KEYS.includes(v.key);
  const key = isEvent ? v.key! : v.key || templateKey(v.name);
  if (!isEvent) {
    if (!v.name.trim()) throw new HttpError(422, "Give the template a name.");
    if (!v.key && (await prisma.crmMessageTemplate.findUnique({ where: { key } })))
      throw new HttpError(409, "A template with this name already exists.");
  }
  const name = isEvent ? EVENT_TEMPLATES[key].name : v.name.trim();
  await prisma.crmMessageTemplate.upsert({
    where: { key },
    create: { key, name, body, isEvent, active: v.active, updatedBy: s.userName },
    update: { name, body, active: v.active, updatedBy: s.userName },
  });
  await recordAudit(prisma, { entity: "CrmMessageTemplate", entityId: key, action: "SAVED", actor: s.userName, detail: { active: v.active } });
}

/** Event template → back to the built-in text; custom template → deleted. */
export async function resetMessageTemplate(s: CrmScope, key: string) {
  if (!canConfigure(s)) throw new HttpError(403, "Only the central CRM team can edit message templates.");
  await prisma.crmMessageTemplate.deleteMany({ where: { key } });
  await recordAudit(prisma, { entity: "CrmMessageTemplate", entityId: key, action: "RESET", actor: s.userName });
}
