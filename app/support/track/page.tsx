import { Suspense } from "react";
import { TrackTicket } from "@/modules/crm/support-public/track-ticket";

export const metadata = { title: "Track your ticket · Seeka Motor" };

export default function TrackPage() {
  return (
    <Suspense>
      <TrackTicket />
    </Suspense>
  );
}
