import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getProductByKey, serializeProduct } from "@/lib/products";
import ProductCard from "@/components/ui/ProductCard";
import Rating from "@/components/ui/Rating";
import Price from "@/components/ui/Price";
import { Badge } from "@/components/ui/Badge";
import { LinkButton } from "@/components/ui/Buttons";
import { ProductActions } from "@/components/products/ProductActions";

export const dynamic = "force-dynamic";

export default async function ProductDetailsPage({ params }) {
  const { slugOrId } = await params;
  const product = serializeProduct(await getProductByKey(slugOrId));

  if (!product) {
    notFound();
  }

  const symbol = product.currencySymbol || "৳";
  const effectivePrice = product.salePrice ?? product.price;
  const hasDiscount = product.oldPrice && Number(product.oldPrice) > effectivePrice;
  const discountPercent = hasDiscount
    ? Math.round(((Number(product.oldPrice) - effectivePrice) / Number(product.oldPrice)) * 100)
    : 0;

  const relatedProducts = await (async () => {
    const { listProducts } = await import("@/lib/products");
    const result = await listProducts(
      { category: product.categorySlug || product.category },
      { page: 1, limit: 4, sort: "rating" }
    );
    return result.items.filter((p) => p._id !== product._id);
  })();

  return (
    <div className="min-h-screen bg-white">
      <nav className="border-b border-navy-100 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-3 sm:px-6 lg:px-8">
          <LinkButton
            href="/products"
            variant="ghost"
            size="sm"
            className="flex items-center gap-1.5 text-navy-600 hover:text-blue-600"
          >
            <ArrowLeft className="h-4 w-4" /> Browse all products
          </LinkButton>
        </div>
      </nav>

      <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
          {/* Product Images */}
          <div className="space-y-4">
            {/* Main Image Slider */}
            <div className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-navy-50 shadow-sm">
              {product.images && product.images.length > 0 ? (
                <div
                  className="flex h-full w-full snap-x snap-mandatory overflow-x-auto scroll-smooth scrollbar-hide"
                  style={{
                    WebkitOverflowScrolling: "touch",
                    scrollbarWidth: "none",
                    msOverflowStyle: "none",
                  }}
                >
                  {product.images.map((image, index) => (
                    <div
                      key={index}
                      className="relative h-full w-full flex-shrink-0 snap-center"
                    >
                      <img
                        src={image}
                        alt={`${product.title} - ${index + 1}`}
                        className="h-full w-full object-cover"
                        loading={index === 0 ? "eager" : "lazy"}
                      />
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flex h-full items-center justify-center text-navy-300">
                  <span className="text-2xl">📦</span>
                </div>
              )}

              {/* Dots Indicator */}
              {product.images && product.images.length > 1 && (
                <div className="pointer-events-none absolute bottom-3 left-0 right-0 flex justify-center gap-1.5">
                  {product.images.map((_, index) => (
                    <span
                      key={index}
                      className="h-1.5 w-1.5 rounded-full bg-white/70 shadow-sm"
                    />
                  ))}
                </div>
              )}

              {product.badge && (
                <span className="absolute left-3 top-3 rounded-full bg-blue-500 px-2.5 py-1 text-xs font-semibold text-white">
                  {product.badge}
                </span>
              )}
              {!product.inStock && (
                <span className="absolute inset-0 flex items-center justify-center bg-white/90 text-xs font-bold uppercase tracking-wide text-rose-600">
                  Out of stock
                </span>
              )}
            </div>
          </div>

          {/* Product Info */}
          <div className="space-y-6">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-navy-400">
                {product.category}
                {product.subCategory && ` / ${product.subCategory}`}
              </p>
              <h1 className="mt-2 text-3xl font-bold tracking-tight text-navy-950">
                {product.title}
              </h1>
              {product.brand && (
                <p className="mt-1 text-sm text-navy-500">
                  Brand: <span className="font-medium text-navy-900">{product.brand}</span>
                </p>
              )}
            </div>

            {/* Rating & Stock */}
            <div className="flex flex-wrap items-center gap-4 text-sm">
              <div className="flex items-center gap-1.5">
                <Rating value={product.rating} count={product.reviewsCount} size="sm" />
              </div>
              <span className="text-navy-400">|</span>
              <span
                className={`font-medium ${product.inStock ? "text-emerald-600" : "text-rose-600"}`}
              >
                {product.inStock ? "In Stock" : "Out of Stock"}
              </span>
              {product.stock > 0 && product.stock <= 5 && (
                <span className="text-xs font-semibold text-amber-600 bg-amber-50 px-2 py-0.5 rounded">
                  Only {product.stock} left
                </span>
              )}
            </div>

            {/* Price */}
            <div className="mt-2 flex items-center gap-4">
              <Price
                value={effectivePrice}
                regular={hasDiscount ? product.oldPrice : undefined}
                symbol={symbol}
                size="lg"
              />
              {hasDiscount && <Badge tone="brand">-{discountPercent}%</Badge>}
            </div>

            {/* Description */}
            <div>
              <h2 className="mb-3 text-lg font-bold text-navy-950">Product Description</h2>
              <p className="text-navy-600 leading-7">{product.description}</p>
            </div>

            {/* Features */}
            {product.features && product.features.length > 0 && (
              <div>
                <h2 className="mb-3 text-lg font-bold text-navy-950">Key Features</h2>
                <ul className="grid gap-2 sm:grid-cols-2">
                  {product.features.map((feature) => (
                    <li
                      key={feature}
                      className="flex items-center gap-2 text-sm text-navy-600"
                    >
                      <span className="text-blue-500">✓</span>
                      {feature}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Quantity selector & Actions */}
            <ProductActions
              product={product}
              symbol={symbol}
              effectivePrice={effectivePrice}
              productUrl={`/products/${encodeURIComponent(slugOrId)}`}
            />
          </div>
        </div>

        {/* Reviews */}
        {product.reviews && product.reviews.length > 0 && (
          <section className="mt-12 border-t border-navy-100 pt-8">
            <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
              <h2 className="mb-6 text-xl font-bold text-navy-950">
                Customer Reviews ({product.reviews.length})
              </h2>
              <div className="space-y-6">
                {product.reviews.map((review, index) => (
                  <div
                    key={index}
                    className="border-b border-navy-100 pb-6 last:border-0"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-blue-100 text-sm font-bold text-blue-600">
                          {(review.userName || "U")?.charAt(0)}
                        </div>
                        <div>
                          <h3 className="font-semibold text-navy-900">
                            {review.userName || "Verified Customer"}
                          </h3>
                          <p className="text-xs text-navy-400">
                            {review.date
                              ? new Date(review.date).toLocaleDateString("en-GB", {
                                  day: "2-digit",
                                  month: "long",
                                  year: "numeric",
                                })
                              : "Recently"}
                          </p>
                        </div>
                      </div>
                      <div className="flex text-yellow-500">
                        {[1, 2, 3, 4, 5].map((star) => (
                          <span key={star}>
                            {star <= (review.rating || 0) ? "★" : "☆"}
                          </span>
                        ))}
                      </div>
                    </div>
                    <p className="mt-3 text-sm leading-6 text-navy-600 whitespace-pre-line">
                      {review.comment || "No comment provided."}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* Related Products */}
        {relatedProducts.length > 0 && (
          <section className="mt-12 border-t border-navy-100 pt-8">
            <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
              <div className="mb-6 flex items-center justify-between">
                <h2 className="text-xl font-bold text-navy-950">Related products</h2>
                <Link
                  href={`/products?category=${encodeURIComponent(
                    product.categorySlug || product.category
                  )}`}
                  className="text-sm font-semibold text-navy-900 hover:text-blue-600"
                >
                  View all →
                </Link>
              </div>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {relatedProducts.map((p) => (
                  <ProductCard key={p._id} product={p} symbol={symbol} />
                ))}
              </div>
            </div>
          </section>
        )}
      </section>
    </div>
  );
}