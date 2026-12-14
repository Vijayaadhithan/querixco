import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import type { Product } from "@/features/commerce/model";
import { PortalDialog } from "./PortalDialog";
import { ProductCard, type ProductComparisonChoice } from "./ProductCard";
import { Comparison } from "./ProductComparison";

export type ProductPreview = {
  products: Product[];
  pool: Product[];
  taskId?: number;
};

export function ProductDialog({
  preview,
  sample = false,
  disabled = false,
  hideCart = false,
  loadPhotos = false,
  comparisonFor,
  onView,
  onPhotoStatus,
  onClose,
  onAsk,
  onSimilar,
  similarLabel = "Find similar products",
}: {
  preview: ProductPreview;
  sample?: boolean;
  disabled?: boolean;
  hideCart?: boolean;
  loadPhotos?: boolean;
  onPhotoStatus?: (id: string, failed: boolean) => void;
  onView?: (id: string) => void;
  comparisonFor?: (product: Product) => ProductComparisonChoice;
  onClose: () => void;
  onAsk?: (product: Product) => void;
  onSimilar?: (product: Product) => void;
  similarLabel?: string;
}) {
  const comparing = preview.products.length > 1;
  const [products, setProducts] = useState(preview.products);
  const [detail, setDetail] = useState<Product | null>(comparing ? null : preview.products[0]);
  const pool = preview.pool;
  useEffect(() => {
    if (detail) onView?.(detail.product_id);
  }, [detail, onView]);

  function navigation(product: Product, change: (next: Product) => void, excluded: Product[] = []) {
    const available = pool.filter(
      (item) => !excluded.some((other) => other.product_id === item.product_id),
    );
    const index = available.findIndex((item) => item.product_id === product.product_id);
    const previous = index > 0 ? available[index - 1] : undefined;
    const next = index >= 0 ? available[index + 1] : undefined;
    if (!previous && !next) return null;
    return (
      <div
        className="store-product-navigation"
        role="group"
        aria-label={`Browse options for ${product.title}`}
      >
        <button
          type="button"
          aria-label={`Previous product from ${product.title}`}
          disabled={!previous}
          onClick={() => previous && change(previous)}
        >
          <ChevronLeft size={16} aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label={`Next product from ${product.title}`}
          disabled={!next}
          onClick={() => next && change(next)}
        >
          <ChevronRight size={16} aria-hidden="true" />
        </button>
      </div>
    );
  }

  return (
    <PortalDialog busy={false} onClose={onClose}>
      <div className="store-modal">
        <header className="store-modal-header">
          <h2 id="portal-dialog-title">{detail ? "Product details" : "Compare products"}</h2>
          <button type="button" aria-label="Close product details" onClick={onClose}>
            <X size={16} aria-hidden="true" />
          </button>
        </header>
        {detail ? (
          <>
            <div className="store-product-toolbar">
              {comparing && (
                <button type="button" onClick={() => setDetail(null)}>
                  Back to comparison
                </button>
              )}
              {navigation(detail, setDetail)}
            </div>
            <ProductCard
              key={detail.product_id}
              product={detail}
              onPhotoStatus={onPhotoStatus}
              details
              pinnedActions
              sample={sample}
              disabled={disabled}
              hideCart={hideCart}
              loadPhotos={loadPhotos}
              comparison={comparisonFor?.(detail)}
              onAsk={onAsk ? () => onAsk(detail) : undefined}
            />
            {onSimilar && (
              <button
                type="button"
                className="store-primary"
                disabled={disabled}
                aria-label={`Find products similar to ${detail.title}`}
                onClick={() => onSimilar(detail)}
              >
                {similarLabel}
              </button>
            )}
          </>
        ) : (
          <Comparison
            products={products}
            sample={sample}
            onDetails={setDetail}
            navigation={(product, index) =>
              navigation(
                product,
                (next) =>
                  setProducts((current) => current.map((item, i) => (i === index ? next : item))),
                products.filter((_, i) => i !== index),
              )
            }
          />
        )}
      </div>
    </PortalDialog>
  );
}
