export type FulfilStage = { label: string; state: "done" | "pending" | "na" | "blocked"; note?: string };

export type BookingFulfilment = {
  booking: {
    id: string; name: string; model: string; variant: string | null;
    status: string; customer: string; dealer: string | null; paymentStatus: string | null;
    amount: number; expectedDeliveryAt: string | null; notes: string | null;
  };
  vehicle: {
    id: string; vin: string; status: string; statusLabel: string;
    deliveredAt: string | null; batterySoH: number | null;
  } | null;
  pdi: { name: string; status: string; completedAt: string | null } | null;
  warrantyCert: string | null;
  stages: FulfilStage[];
};
