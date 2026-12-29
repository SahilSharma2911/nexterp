import { User, Phone, Mail, MapPin } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export type PartyProfile = {
  code: string;
  legalName: string | null;
  gstin: string | null;
  contactPerson: string | null;
  phone: string | null;
  email: string | null;
  addressLine1: string | null;
  addressLine2: string | null;
  city: string | null;
  state: string | null;
  postalCode: string | null;
  country: string | null;
};

function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <p className="text-[11px] tracking-wide text-muted-foreground uppercase">
        {label}
      </p>
      <p className="mt-0.5 font-medium">{value || "—"}</p>
    </div>
  );
}

// Shared profile card — a party's code, legal name, GST, contacts and address.
// Used for the distributor's own profile and each dealer's profile.
export function PartyProfileCard({
  title = "Profile",
  profile,
}: {
  title?: string;
  profile: PartyProfile;
}) {
  const address = [
    profile.addressLine1,
    profile.addressLine2,
    [profile.city, profile.state].filter(Boolean).join(", "),
    [profile.postalCode, profile.country].filter(Boolean).join(" "),
  ]
    .filter((x) => x && x.trim())
    .join("\n");

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm">{title}</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-x-8 gap-y-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
        <Field label="Code" value={profile.code} />
        {profile.legalName && <Field label="Legal name" value={profile.legalName} />}
        {profile.gstin && <Field label="GSTIN" value={profile.gstin} />}
        <Field
          label="Contact person"
          value={
            profile.contactPerson ? (
              <span className="inline-flex items-center gap-1.5">
                <User className="size-3.5 text-muted-foreground" />
                {profile.contactPerson}
              </span>
            ) : null
          }
        />
        <Field
          label="Phone"
          value={
            profile.phone ? (
              <span className="inline-flex items-center gap-1.5">
                <Phone className="size-3.5 text-muted-foreground" />
                {profile.phone}
              </span>
            ) : null
          }
        />
        <Field
          label="Email"
          value={
            profile.email ? (
              <span className="inline-flex items-center gap-1.5">
                <Mail className="size-3.5 text-muted-foreground" />
                {profile.email}
              </span>
            ) : null
          }
        />
        <div className="sm:col-span-2 lg:col-span-3">
          <p className="text-[11px] tracking-wide text-muted-foreground uppercase">
            Address
          </p>
          {address ? (
            <p className="mt-0.5 flex items-start gap-1.5 font-medium whitespace-pre-line">
              <MapPin className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
              {address}
            </p>
          ) : (
            <p className="mt-0.5 text-muted-foreground">—</p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
