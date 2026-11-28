import React from 'react';
import { supabase, fetchWithCache } from '@/lib/supabase/client';
import { notFound } from 'next/navigation';
import { ProductDetailClient } from './ProductDetailClient';

// Always render fresh product prices, stock, and Bundle & Save discounts immediately after Admin edits
export const dynamic = 'force-dynamic';

interface ProductPageProps {
  params: Promise<{ slug: string }>;
}

export default async function ProductPage({ params }: ProductPageProps) {
  const { slug } = await params;

  // Query live product details (explicit columns for fast payload)
  const { data: product, error } = await supabase
    .from('products')
    .select(
      'id, name, slug, short_description, full_description, brand, sku, barcode, status, is_featured, is_new_arrival, is_clearance, is_crazy_deal, is_bundle_offer, is_minor_fault, regular_price, sale_price, cost_price, compare_at_price, category_id, gender, age_group, product_type, tags, main_image, gallery_images, track_inventory, total_stock, low_stock_threshold, created_at, updated_at, size_guide, quantity_discounts_enabled, quantity_discounts'
    )
    .eq('slug', slug)
    .single();

  if (error || !product) {
    notFound();
  }

  const productData: any = { ...product };

  // Fetch category hierarchy using 5-min in-memory cache to minimize Supabase reads
  const categoryInfo = productData.category_id
    ? await fetchWithCache(`pdp_cat_${productData.category_id}`, async () => {
        const targetIds: string[] = [];
        const { data: category } = await supabase
          .from('categories')
          .select('id, name, slug, parent_id')
          .eq('id', productData.category_id)
          .single();

        if (category) {
          targetIds.push(category.id);
          if (category.parent_id) {
            targetIds.push(category.parent_id);
            const { data: siblingCategories } = await supabase
              .from('categories')
              .select('id')
              .eq('parent_id', category.parent_id)
              .eq('is_active', true);
            siblingCategories?.forEach((s) => {
              if (!targetIds.includes(s.id)) targetIds.push(s.id);
            });
          } else {
            const { data: childCategories } = await supabase
              .from('categories')
              .select('id')
              .eq('parent_id', category.id)
              .eq('is_active', true);
            childCategories?.forEach((c) => {
              if (!targetIds.includes(c.id)) targetIds.push(c.id);
            });
          }
        }
        return { category, targetIds };
      }, 300)
    : { category: null, targetIds: [] as string[] };

  if (categoryInfo.category) {
    productData.category = categoryInfo.category;
  }
  const targetCategoryIds = categoryInfo.targetIds;

  // Fetch product variants separately
  const { data: variants } = await supabase
    .from('product_variants')
    .select('id, product_id, size, color, sku, price, sale_price, stock, is_active')
    .eq('product_id', productData.id)
    .eq('is_active', true);

  productData.variants = (variants as any) || [];

  // Fetch dynamic, category-relevant related products (cached 5 min to save DB reads)
  const relatedProducts = await fetchWithCache(
    `pdp_rel_${productData.id}`,
    async () => {
      const list: any[] = [];
      if (targetCategoryIds.length > 0) {
        const { data: catProducts } = await supabase
          .from('products')
          .select('id, name, slug, main_image, regular_price, sale_price, compare_at_price, is_crazy_deal, is_new_arrival')
          .in('category_id', targetCategoryIds)
          .eq('status', 'active')
          .neq('id', productData.id)
          .order('created_at', { ascending: false })
          .limit(4);

        if (catProducts && catProducts.length > 0) {
          list.push(...catProducts);
        }
      }

      if (list.length < 4) {
        const { data: fallbackProducts } = await supabase
          .from('products')
          .select('id, name, slug, main_image, regular_price, sale_price, compare_at_price, is_crazy_deal, is_new_arrival')
          .eq('status', 'active')
          .neq('id', productData.id)
          .order('created_at', { ascending: false })
          .limit(8);

        if (fallbackProducts) {
          const existingIds = new Set(list.map((p) => p.id));
          for (const item of fallbackProducts) {
            if (!existingIds.has(item.id) && list.length < 4) {
              list.push(item);
              existingIds.add(item.id);
            }
          }
        }
      }
      return list;
    },
    300
  );

  return (
    <ProductDetailClient
      product={productData}
      relatedProducts={relatedProducts}
    />
  );
}
