import { createDealerRequest } from "@/lib/services/dealer-portal";

// Seeds one dealer portal request exactly as the portal would — so it lands in
// Stock → Item Requests AND fires the "New item request" notification.
async function main() {
  const dealerId = "a5b67413-bde4-4f03-9bec-2c2eb20066be"; // Capital EV Hub (DLR-DEL)
  const created = await createDealerRequest(
    dealerId,
    {
      priority: "HIGH",
      requiredBy: null,
      purpose: "Showroom demo units + service spares",
      remarks: "Raised from the dealer portal (seed)",
      lines: [
        { itemId: "d76cd265-43bf-49ec-86e8-e39f4769f23a", qty: 2 }, // E-Scooter City (Demo) — finished product
        { itemId: "35b6901d-0954-4a0e-845b-722defb3502d", qty: 10 }, // Brake Pad Set — spare part
        { itemId: "16f0436f-13df-4ff8-a198-f6f97f443676", qty: 5 }, // Demo EV Helmet — accessory
      ],
    },
    "dealer@capitalevhub.example",
  );
  console.log("Seeded dealer request:", created.name, "→ /stock/item-requests/" + created.id);
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
