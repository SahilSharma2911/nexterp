// Scopes the CRM's shared table look (see `.crm-ui` in globals.css).
export default function CrmLayout({ children }: { children: React.ReactNode }) {
  return <div className="crm-ui">{children}</div>;
}
