import { createFileRoute } from "@tanstack/react-router";
import { CommerceDemo } from "@/components/commerce/CommerceDemo";
import { PortalFrame, PortalGate } from "@/components/commerce/Portal";
import { usePortalUser } from "@/features/commerce/portal-context";
import { STOREFRONTS, type StorefrontID } from "@/features/commerce/storefronts";

function ShopHome() {
  const user = usePortalUser();
  const departments = (Object.keys(STOREFRONTS) as StorefrontID[]).filter((id) =>
    user?.storefronts.includes(id),
  );
  if (departments[0]) {
    return (
      <CommerceDemo
        key={departments[0]}
        storefront={departments[0]}
        homeDepartments={departments}
      />
    );
  }
  return (
    <PortalFrame>
      <div className="portal-card portal-empty">
        <h1>No departments assigned</h1>
        <p>Contact your administrator for catalog access.</p>
      </div>
    </PortalFrame>
  );
}
export const Route = createFileRoute("/demo/commerce")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Querix Shop — Interactive commerce demo" },
      {
        name: "description",
        content: "Browse the Querix catalog and shop with a conversational assistant.",
      },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: () => (
    <PortalGate>
      <ShopHome />
    </PortalGate>
  ),
});
