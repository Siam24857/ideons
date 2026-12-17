"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useStore } from "@/components/providers/StoreProvider";
import { useState, useEffect, useRef } from "react";
import {
  FiArrowLeft,
  FiHeart,
  FiShoppingCart,
  FiStar,
  FiMinus,
  FiPlus,
  FiTruck,
  FiShield,
  FiUser,
} from "react-icons/fi";
import { PackageX } from "lucide-react";
import WhatsAppOrderButton from "@/components/products/WhatsAppOrderButton";
import WhatsAppMobilePopup from "@/components/products/WhatsAppMobilePopup";

export default function ProductDetails({ productDetails }) {
  const product = productDetails?.product ?? productDetails;
  const router = useRouter();

  const { addToCart, authLoading: isPending, user: userdata } = useStore();

  const [quantity, setQuantity] = useState(1);
  const [currentImageIndex, setCurrentImageIndex] = useState(0);
  const [zoomOpen, setZoomOpen] = useState(false);
  const touchStartX = useRef(null);
  const touchDeltaX = useRef(0);
  const [reviewFilter, setReviewFilter] = useState(0);
  const [reviewSort, setReviewSort] = useState("newest");
  const [adding, setAdding] = useState(false);
  const [visibleCount, setVisibleCount] = useState(5);
  const [reviewData, setReviewData] = useState({
    name: "",
    rating: 5,
    title: "",
    comment: "",
  });

  const images = Array.isArray(product?.images) && product.images.length > 0
    ? product.images
    : (product?.image ? [product.image] : []);

  const effectivePrice =
    product?.effectivePrice ?? product?.salePrice ?? product?.price;

  const allReviews = Array.isArray(product?.reviews) ? product.reviews : [];

  // Rating distribution
  const ratingCounts = [5, 4, 3, 2, 1].map((star) => ({
    star,
    count: allReviews.filter((r) => Number(r.rating) === star).length,
  }));
  const totalReviews = allReviews.length;
  const avgRating = totalReviews
    ? (allReviews.reduce((s, r) => s + (Number(r.rating) || 0), 0) / totalReviews).toFixed(1)
    : (product?.rating || 0);

  // Filter + sort
  const filteredReviews = allReviews
    .filter((r) => reviewFilter === 0 || Number(r.rating) === reviewFilter)
    .sort((a, b) => {
      if (reviewSort === "highest") return (Number(b.rating) || 0) - (Number(a.rating) || 0);
      if (reviewSort === "lowest") return (Number(a.rating) || 0) - (Number(b.rating) || 0);
      // newest: by date desc
      return new Date(b.date || 0) - new Date(a.date || 0);
    });
  const visibleReviews = filteredReviews.slice(0, visibleCount);

  if (!product) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-gray-100">
        <h1 className="text-2xl font-bold text-gray-700">
          Product not found
        </h1>
      </main>
    );
  }

  // ---- Image slider helpers ----
  const goToImage = (index) => {
    if (images.length === 0) return;
    const clamped = Math.max(0, Math.min(images.length - 1, index));
    setCurrentImageIndex(clamped);
  };

  const handleTouchStart = (e) => {
    touchStartX.current = e.touches[0].clientX;
    touchDeltaX.current = 0;
  };

  const handleTouchMove = (e) => {
    if (touchStartX.current == null) return;
    touchDeltaX.current = e.touches[0].clientX - touchStartX.current;
  };

  const handleTouchEnd = () => {
    const delta = touchDeltaX.current;
    const threshold = 40;
    if (delta > threshold) {
      goToImage(currentImageIndex - 1);
    } else if (delta < -threshold) {
      goToImage(currentImageIndex + 1);
    }
    touchStartX.current = null;
    touchDeltaX.current = 0;
  };

  const handleReviewSubmit = async (e) => {
    e.preventDefault();
    if (!userdata) {
      alert("Please login to write a review.");
      return;
    }
    if (!reviewData.comment.trim()) {
      alert("Please write a review comment.");
      return;
    }
    try {
      const res = await fetch(`/api/products/${product._id}/reviews`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rating: reviewData.rating,
          title: reviewData.title || "",
          comment: reviewData.comment,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        alert(data?.message || "Failed to submit review.");
        return;
      }
      alert("Review submitted successfully!");
      setReviewData({ name: "", rating: 5, title: "", comment: "" });
    } catch (err) {
      alert("Something went wrong. Please try again.");
    }
  };

  const handleAddToCart = async () => {
    if (product.stock <= 0) {
      alert("This product is out of stock.");
      return;
    }

    try {
      setAdding(true);
      await addToCart({ productId: product._id, quantity });
    } catch (err) {
      console.error("Add to cart error:", err);
      alert("Something went wrong. Please try again.");
    } finally {
      setAdding(false);
    }
  };

  return (
    <>
      <style jsx>{`
        @keyframes buy-now-bounce {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(-4px); }
        }
        @keyframes buy-now-pulse {
          0%, 100% { opacity: 0.6; transform: scale(1); }
          50% { opacity: 1; transform: scale(1.2); }
        }
        .buy-now-fire {
          animation: buy-now-bounce 1s ease-in-out infinite;
        }
        .buy-now-glow {
          animation: buy-now-pulse 2s ease-in-out infinite;
        }
      `}</style>

      <main className="min-h-screen bg-[#F5F7FA]">
      {/* Back */}
      <div className="mx-auto max-w-7xl px-3 sm:px-6 lg:px-8 pt-4 sm:pt-6">
        <Link
          href="/ProductBrowse"
          className="inline-flex items-center gap-2 text-sm font-medium text-navy-600 hover:text-blue-600"
        >
          <FiArrowLeft />
          Back to Marketplace
        </Link>
      </div>

      {/* Product Details */}
      <section className="mx-auto max-w-7xl px-3 sm:px-6 lg:px-8 py-4 sm:py-6">
        <div className="grid gap-4 sm:gap-6 rounded-2xl bg-white p-3 sm:p-4 lg:p-6 lg:grid-cols-2">
           {/* Images */}
           <div>
             <div
               className="relative w-full overflow-hidden rounded-xl bg-[#EAEDED] touch-target"
               onTouchStart={handleTouchStart}
               onTouchMove={handleTouchMove}
               onTouchEnd={handleTouchEnd}
             >
               {images.length > 0 ? (
                 <>
                   {/* Horizontal swipeable track */}
                   <div
                     className="flex transition-transform duration-300 ease-out"
                     style={{ transform: `translateX(-${currentImageIndex * 100}%)` }}
                   >
                     {images.map((image, index) => (
                       <div
                         key={index}
                         className="w-full flex-shrink-0 flex items-center justify-center"
                         style={{ minWidth: "100%" }}
                       >
                         <img
                           src={image}
                           alt={`${product.title} ${index + 1}`}
                           className="aspect-[4/5] w-full object-contain select-none cursor-zoom-in"
                           draggable={false}
                           onClick={() => setZoomOpen(true)}
                           onError={(e) => {
                             e.currentTarget.src =
                               "https://via.placeholder.com/600x600?text=No+Image";
                           }}
                         />
                       </div>
                     ))}
                   </div>

                   {product.badge && (
                     <span className="absolute left-3 top-3 z-10 rounded-full bg-[#FFC928] px-3 py-1 text-[11px] font-semibold text-[#123B69]">
                       {product.badge}
                     </span>
                   )}

                   <button
                     onClick={(e) => {
                       e.stopPropagation();
                       console.log("Wishlist:", product);
                     }}
                     className="absolute right-3 top-3 z-10 rounded-full border bg-white p-2 shadow-sm transition hover:border-rose-300 touch-target"
                   >
                     <FiHeart size={18} />
                   </button>

                   {images.length > 1 && (
                     <>
                       <button
                         onClick={(e) => {
                           e.stopPropagation();
                           goToImage(currentImageIndex - 1);
                         }}
                         disabled={currentImageIndex === 0}
                         className="hidden sm:flex absolute left-2 top-1/2 -translate-y-1/2 z-10 rounded-full bg-white/90 p-2 shadow hover:bg-white disabled:opacity-40 touch-target"
                         aria-label="Previous image"
                       >
                         ‹
                       </button>
                       <button
                         onClick={(e) => {
                           e.stopPropagation();
                           goToImage(currentImageIndex + 1);
                         }}
                         disabled={currentImageIndex === images.length - 1}
                         className="hidden sm:flex absolute right-2 top-1/2 -translate-y-1/2 z-10 rounded-full bg-white/80 p-2 shadow hover:bg-white disabled:opacity-40"
                         aria-label="Next image"
                       >
                         ›
                       </button>
                       <span className="absolute bottom-2 right-2 z-10 rounded-full bg-black/60 px-2 py-1 text-xs text-white">
                         {currentImageIndex + 1}/{images.length}
                       </span>
                     </>
                   )}
                 </>
               ) : (
                 <div className="flex aspect-[4/5] w-full items-center justify-center text-navy-400">
                   <PackageX className="h-12 w-12" />
                 </div>
               )}
             </div>

             {/* Dots indicator (mobile + desktop) */}
             {images.length > 1 && (
               <div className="mt-3 flex items-center justify-center gap-1.5">
                 {images.map((_, index) => (
                   <button
                     key={index}
                     type="button"
                     aria-label={`Go to image ${index + 1}`}
                     onClick={() => goToImage(index)}
                     className={`h-2 rounded-full transition-all ${
                       currentImageIndex === index
                         ? "w-5 bg-[#123B69]"
                         : "w-2 bg-[#123B69]/25"
                     }`}
                   />
                 ))}
               </div>
             )}

             {/* Thumbnails - horizontal scrollable strip, not full grid */}
             {images.length > 1 && (
               <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
                 {images.map((image, index) => (
                   <button
                     key={index}
                     onClick={() => goToImage(index)}
                     className={`h-16 w-16 flex-shrink-0 overflow-hidden rounded-lg border-2 transition ${
                       currentImageIndex === index
                         ? "border-[#123B69]"
                         : "border-gray-200"
                     }`}
                   >
                     <img
                       src={image}
                       alt=""
                       className="h-full w-full object-cover"
                       onError={(e) => {
                         e.currentTarget.style.display = "none";
                       }}
                     />
                   </button>
                 ))}
               </div>
             )}
           </div>

           {/* Zoom modal */}
           {zoomOpen && (
             <div
               className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4"
               onClick={() => setZoomOpen(false)}
             >
               <button
                 onClick={(e) => {
                   e.stopPropagation();
                   goToImage(currentImageIndex - 1);
                 }}
                 className="absolute left-4 top-1/2 -translate-y-1/2 rounded-full bg-white/20 p-3 text-white hover:bg-white/40"
                 aria-label="Previous"
               >
                 ‹
               </button>
               <img
                 src={images[currentImageIndex]}
                 alt={product.title}
                 className="max-h-full max-w-full object-contain"
                 onClick={(e) => e.stopPropagation()}
               />
               <button
                 onClick={(e) => {
                   e.stopPropagation();
                   goToImage(currentImageIndex + 1);
                 }}
                 className="absolute right-4 top-1/2 -translate-y-1/2 rounded-full bg-white/20 p-3 text-white hover:bg-white/40"
                 aria-label="Next"
               >
                 ›
               </button>
               <button
                 onClick={() => setZoomOpen(false)}
                 className="absolute right-4 top-4 rounded-full bg-white/20 p-2 text-white hover:bg-white/40"
                 aria-label="Close"
               >
                 ✕
               </button>
               <span className="absolute bottom-4 left-1/2 -translate-x-1/2 rounded-full bg-white/20 px-3 py-1 text-sm text-white">
                 {currentImageIndex + 1}/{images.length}
               </span>
             </div>
           )}

          {/* Information */}
          <div>
            <p className="text-sm font-medium text-[#FFC928]">
              {product.category}
              {product.subCategory && ` / ${product.subCategory}`}
            </p>

            <h1 className="mt-2 sm:mt-3 text-2xl sm:text-3xl font-bold text-[#0B2545]">
              {product.title}
            </h1>

            {product.brand && (
              <p className="mt-1 sm:mt-2 text-sm text-[#123B69]/70">
                Brand: <span className="font-medium">{product.brand}</span>
              </p>
            )}

            {/* Rating */}
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-1">
                <FiStar className="text-[#FFC928]" fill="currentColor" />
                <span className="font-semibold">{product.rating}</span>
              </div>

              <span className="text-gray-400">|</span>

              <span className="text-sm text-gray-500">
                {product.reviewsCount ?? product.reviews?.length ?? 0} Reviews
              </span>

              <span className="text-gray-400">|</span>

              <span
                className={`text-sm ${
                  product.stock > 0 ? "text-green-600" : "text-red-600"
                }`}
              >
                {product.stock > 0 ? "In Stock" : "Out of Stock"}
              </span>
            </div>

            {/* Price */}
            <div className="mt-5 sm:mt-6 flex items-center gap-4">
              <span className="text-3xl sm:text-4xl font-bold text-[#0B2545]">
                {product.price}
              </span>

              {product.oldPrice && (
                <span className="text-lg text-[#123B69]/60 line-through">
                  {product.oldPrice}
                </span>
              )}

              {product.discount > 0 && (
                <span className="rounded-full bg-[#FFC928]/20 px-3 py-1 text-sm font-semibold text-[#B45309]">
                  -{product.discount}%
                </span>
              )}
            </div>

            {/* Description */}
            <p className="mt-5 sm:mt-6 leading-7 text-[#123B69]/80">
              {product.description}
            </p>

            {/* Features */}
            <div className="mt-5 sm:mt-6">
              <h2 className="mb-3 sm:mb-4 font-bold text-[#0B2545]">Key Features</h2>

              <ul className="mt-2 grid gap-2 sm:grid-cols-2">
                {product.features?.map((feature) => (
                  <li key={feature} className="text-sm text-[#123B69]/80">
                    ✓ {feature}
                  </li>
                ))}
              </ul>
            </div>

            {/* Quantity */}
            <div className="mt-6 sm:mt-7 flex items-center gap-4">
              <span className="font-medium text-[#123B69]">Quantity:</span>

              <div className="flex items-center rounded-lg border border-[#123B69]/30">
                <button
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  className="p-2 sm:p-3 text-[#123B69] hover:bg-[#F5F7FA] touch-target"
                >
                  <FiMinus />
                </button>

                <span className="w-10 text-center text-sm font-medium">{quantity}</span>

                <button
                  onClick={() =>
                    setQuantity((q) => Math.min(product.stock, q + 1))
                  }
                  className="p-2 sm:p-3 text-[#123B69] hover:bg-[#F5F7FA] touch-target"
                >
                  <FiPlus />
                </button>
              </div>
            </div>

            {/* Buttons */}
            <div className="mt-6 sm:mt-7 flex flex-col sm:flex-row sm:flex-wrap gap-3">
              <button
                onClick={handleAddToCart}
                disabled={adding || isPending || product.stock <= 0}
                className="flex w-full sm:flex-1 items-center justify-center gap-2 rounded-lg bg-[#123B69] px-5 py-3 font-semibold text-white hover:bg-[#0B2545] disabled:cursor-not-allowed disabled:opacity-50 transition-all touch-target"
              >
                <FiShoppingCart />
                {adding ? "Adding…" : "Add to Cart"}
              </button>

              <button
                onClick={async () => {
                  if (product.stock <= 0) {
                    alert("This product is out of stock.");
                    return;
                  }
                  const checkoutPath = `/checkout?buyNowProductId=${encodeURIComponent(
                    product._id
                  )}&quantity=${quantity}`;
                  if (!userdata) {
                    // Return to this product page after authentication; the
                    // Buy Now flow itself is unchanged for signed-in users.
                    const returnTo = `${window.location.pathname}${window.location.search}`;
                    router.push(`/signin?callbackURL=${encodeURIComponent(returnTo)}`);
                    return;
                  }
                  router.push(checkoutPath);
                }}
                disabled={adding || isPending || product.stock <= 0}
                className="flex w-full sm:flex-1 relative rounded-lg border border-[#FFC928] px-5 py-3 font-semibold text-[#123B69] bg-[#FFF7FA] overflow-hidden transition-all hover:bg-[#FFC928]/20 disabled:cursor-not-allowed disabled:opacity-50 touch-target"
              >
                <div className="flex items-center gap-2">
                  <span className="text-[#FFC928]">🔥</span>
                  Buy Now
                </div>
              </button>

              <WhatsAppOrderButton
                productTitle={product.title}
                price={effectivePrice}
                symbol={product.currencySymbol || "৳"}
                productUrl={`/productdettails/${encodeURIComponent(product._id)}`}
                size="md"
                className="sm:flex-1 sm:min-w-[170px]"
              />
            </div>

            {/* Seller */}
            <div className="mt-5 sm:mt-6 rounded-xl bg-[#EAEDED] p-4 sm:p-5">
              <div className="flex items-center gap-3">
                <div className="flex h-10 sm:h-11 w-10 sm:w-11 items-center justify-center rounded-full bg-[#0B2545] text-[#FFC928]">
                  <FiUser size={18} />
                </div>

                <div>
                  <p className="text-xs text-[#123B69]/60">Sold by</p>
                  <h3 className="font-bold text-[#0B2545]">
                    {product.seller?.name ?? product.seller}
                  </h3>
                  {product.seller?.rating && (
                    <p className="text-xs text-[#123B69]/60">
                      ⭐ {product.seller.rating}
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* Delivery */}
            <div className="mt-4 sm:mt-5 grid gap-3 sm:grid-cols-2">
              <div className="flex gap-3 rounded-lg border border-[#123B69]/30 bg-white p-4 sm:p-5">
                <FiTruck className="text-[#0B2545]" size={18} />
                <div>
                  <p className="text-sm font-semibold text-[#0B2545]">Fast Delivery</p>
                  <p className="text-xs text-[#123B69]/60">
                    Delivery available
                  </p>
                </div>
              </div>

              <div className="flex gap-3 rounded-lg border border-[#123B69]/30 bg-white p-4 sm:p-5">
                <FiShield className="text-[#0B2545]" size={18} />
                <div>
                  <p className="text-sm font-semibold text-[#0B2545]">Buyer Protection</p>
                  <p className="text-xs text-[#123B69]/60">Secure purchase</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Reviews */}
      <section className="mx-auto max-w-7xl px-3 sm:px-6 lg:px-8 pb-10 sm:pb-12">
        <div className="grid gap-4 sm:gap-6 lg:grid-cols-[1fr_380px]">
          {/* Review List */}
          <div className="rounded-2xl bg-white p-6 shadow-sm">
            <h2 className="text-xl sm:text-2xl font-bold text-[#0B2545]">Customer Reviews</h2>

            <div className="mt-5 sm:mt-6 flex items-center gap-4 sm:gap-5 rounded-xl bg-[#EAEDED] p-4 sm:p-5">
              <div>
                <p className="text-3xl sm:text-4xl font-bold text-[#0B2545]">
                  {avgRating}
                </p>

                <div className="mt-1 flex text-[#FFC928]">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <FiStar
                      key={star}
                      size={16}
                      fill={
                        star <= Math.round(Number(avgRating))
                          ? "currentColor"
                          : "none"
                      }
                    />
                  ))}
                </div>

                <p className="mt-1 text-xs text-[#123B69]/60">
                  {totalReviews} reviews
                </p>
              </div>

              {/* Rating distribution */}
              <div className="flex-1 space-y-1">
                {ratingCounts.map(({ star, count }) => (
                  <div key={star} className="flex items-center gap-2 text-xs">
                    <span className="w-6 text-gray-600">{star}★</span>
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-gray-200">
                      <div
                        className="h-full bg-yellow-400"
                        style={{ width: totalReviews ? `${(count / totalReviews) * 100}%` : "0%" }}
                      />
                    </div>
                    <span className="w-8 text-right text-gray-500">{count}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Filters & Sort */}
            <div className="mt-4 flex flex-wrap items-center gap-2">
              {[0, 5, 4, 3, 2, 1].map((star) => (
                <button
                  key={star}
                  onClick={() => { setReviewFilter(star); setVisibleCount(5); }}
                  className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                    reviewFilter === star
                      ? "bg-purple-600 text-white"
                      : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                  }`}
                >
                  {star === 0 ? "All" : `${star} Star`}
                </button>
              ))}
              <select
                value={reviewSort}
                onChange={(e) => setReviewSort(e.target.value)}
                className="ml-auto rounded-lg border border-gray-200 bg-white px-2 py-1 text-xs text-gray-700"
              >
                <option value="newest">Newest First</option>
                <option value="highest">Highest Rating</option>
                <option value="lowest">Lowest Rating</option>
              </select>
            </div>

            {visibleReviews.length ? (
              visibleReviews.map((review, index) => (
                <div key={index} className="py-6 border-b border-gray-100 last:border-0">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-full bg-purple-100 text-sm font-bold text-purple-600">
                        {(review.userName ?? "U")?.charAt(0)}
                      </div>

                      <div>
                        <h3 className="font-semibold">
                          {review.userName || "Verified Customer"}
                        </h3>
                        <p className="text-xs text-gray-400">
                          {review.date
                            ? new Date(review.date).toLocaleDateString("en-GB", { day: "2-digit", month: "long", year: "numeric" })
                            : "Recently"}
                        </p>
                      </div>
                    </div>

                    <div className="flex text-yellow-500">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <FiStar
                          key={star}
                          size={14}
                          fill={
                            star <= (review.rating || 0) ? "currentColor" : "none"
                          }
                        />
                      ))}
                    </div>
                  </div>

                  <p className="mt-4 text-sm leading-6 text-gray-600 whitespace-pre-line">
                    {review.comment || "No comment provided."}
                  </p>
                </div>
              ))
            ) : (
              <p className="py-6 text-sm text-gray-500">
                No reviews yet. Be the first to review this product!
              </p>
            )}

            {visibleCount < filteredReviews.length && (
              <button
                onClick={() => setVisibleCount((v) => v + 5)}
                className="mt-4 w-full rounded-lg border border-purple-600 py-2 text-sm font-semibold text-purple-600 hover:bg-purple-50"
              >
                Load More Reviews ({filteredReviews.length - visibleCount} more)
              </button>
            )}
          </div>

          {/* Write Review */}
          <div className="h-fit rounded-2xl bg-white p-6 shadow-sm">
            <h2 className="text-xl font-bold">Write a Review</h2>

            <form onSubmit={handleReviewSubmit} className="mt-5 space-y-4">
              <input
                type="text"
                placeholder="Your name"
                value={reviewData.name}
                onChange={(e) =>
                  setReviewData({
                    ...reviewData,
                    name: e.target.value,
                  })
                }
                required
                className="w-full rounded-lg border px-4 py-3 outline-none focus:border-purple-500"
              />

              <div>
                <label className="mb-2 block text-sm font-medium">
                  Rating
                </label>

                <select
                  value={reviewData.rating}
                  onChange={(e) =>
                    setReviewData({
                      ...reviewData,
                      rating: Number(e.target.value),
                    })
                  }
                  className="w-full rounded-lg border px-4 py-3 outline-none"
                >
                  <option value={5}>★★★★★ - 5</option>
                  <option value={4}>★★★★☆ - 4</option>
                  <option value={3}>★★★☆☆ - 3</option>
                  <option value={2}>★★☆☆☆ - 2</option>
                  <option value={1}>★☆☆☆☆ - 1</option>
                </select>
              </div>

              <textarea
                placeholder="Write your review..."
                rows={5}
                value={reviewData.comment}
                onChange={(e) =>
                  setReviewData({
                    ...reviewData,
                    comment: e.target.value,
                  })
                }
                required
                className="w-full resize-none rounded-lg border px-4 py-3 outline-none focus:border-purple-500"
              />

              <button
                type="submit"
                className="w-full rounded-lg bg-purple-600 px-4 py-3 font-semibold text-white hover:bg-purple-700"
              >
                Submit Review
              </button>
            </form>
          </div>
        </div>
      </section>
    </main>
    <WhatsAppMobilePopup
      productTitle={product.title}
      price={effectivePrice}
      symbol={product.currencySymbol || "৳"}
      productUrl={`/productdettails/${encodeURIComponent(product._id)}`}
    />
    </>
  );
}