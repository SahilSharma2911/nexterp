"use client";

import { PageHeader } from "@/components/page-header";
import { NewButton } from "@/components/new-button";
import { PdiAnalytics } from "./pdi-analytics";
import { PdiTable } from "./pdi-table";

export function PdiView() {
  return (
    <>
      <PageHeader
        title="Pre-Delivery Inspections"
        subtitle="Quality checks, defects & sign-off before vehicle handover"
        actions={
          <NewButton href="/dms/pdi/new" label="New PDI" area="dms" />
        }
      />

      <div className="space-y-6">
        <PdiAnalytics />
        <PdiTable />
      </div>
    </>
  );
}
