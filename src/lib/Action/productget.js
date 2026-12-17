import { getProductByKey, listProducts, serializeProduct } from "@/lib/products";

/**
 * Legacy storefront helpers used by /ProductBrowse and /productdettails.
 * They now read the shared catalog layer directly instead of calling a
 * separate localhost:5000 backend, so they work on deployed/mobile hosts too.
 */
export const allProducts = async () => {
  const result = await listProducts(
    { isActive: true },
    { page: 1, limit: 100, sort: "featured" }
  );
  return result.items;
};

export const Productsdettails = async (id) => {
  const product = await getProductByKey(id);
  return serializeProduct(product);
};
