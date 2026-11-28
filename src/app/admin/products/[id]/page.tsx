'use client';

import React, { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { supabase } from '@/lib/supabase/client';
import { triggerRevalidate } from '@/lib/revalidate';
import { uploadImageToSupabase } from '@/lib/supabase/storage';
import { Category, Product, ProductVariant, QuantityDiscountTier } from '@/types';
import { ArrowLeft, Save, Upload, Plus, Trash2, CheckCircle2, AlertCircle, Ruler, FolderTree } from 'lucide-react';
import QuantityDiscountsBuilder from '@/components/admin/QuantityDiscountsBuilder';
import { DEFAULT_QUANTITY_TIERS, sanitizeTiersForSave } from '@/lib/quantityDiscounts';

interface CustomVariant {
  id?: string;
  size: string;
  color: string;
  price: string;
  salePrice: string;
  stock: string;
  sku: string;
}

interface SizeMeasurementRow {
  col0: string; // Size
  col1: string; // Measurement 1 (e.g. Chest)
  col2: string; // Measurement 2 (e.g. Length)
  col3: string; // Measurement 3 (e.g. Shoulder)
}

export default function EditProductPage() {
  const router = useRouter();
  const params = useParams();
  const productId = params.id as string;

  const [categories, setCategories] = useState<Category[]>([]);
  const [loadingProduct, setLoadingProduct] = useState(true);
  const [formData, setFormData] = useState({
    name: '',
    slug: '',
    shortDescription: '',
    fullDescription: '',
    categoryId: '',
    brand: "Imani's Collection",
    sku: '',
    regularPrice: '1499',
    salePrice: '999',
    totalStock: '50',
    gender: 'Unisex',
    isCrazyDeal: true,
    isNewArrival: true,
    isClearance: false,
    isBundleOffer: false,
  });

  const [mainImage, setMainImage] = useState<string>('');
  const [galleryImages, setGalleryImages] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [variants, setVariants] = useState<CustomVariant[]>([]);
  const [enableSizeGuide, setEnableSizeGuide] = useState<boolean>(true);
  const [sizeGuideHeaders, setSizeGuideHeaders] = useState<[string, string, string, string]>([
    'Size',
    'Chest',
    'Length',
    'Shoulder',
  ]);
  const [sizeMeasurements, setSizeMeasurements] = useState<SizeMeasurementRow[]>([]);
  const [enableQuantityDiscounts, setEnableQuantityDiscounts] = useState<boolean>(false);
  const [quantityTiers, setQuantityTiers] = useState<QuantityDiscountTier[]>(DEFAULT_QUANTITY_TIERS);

  useEffect(() => {
    const fetchData = async () => {
      setLoadingProduct(true);
      // Fetch Categories
      const { data: catData } = await supabase.from('categories').select('*').order('sort_order', { ascending: true }).order('name', { ascending: true });
      if (catData) setCategories(catData);

      // Fetch Product Details
      const { data: prod, error: prodErr } = await supabase
        .from('products')
        .select('*')
        .eq('id', productId)
        .single();

      if (prodErr || !prod) {
        setStatusMsg({ type: 'error', text: 'Product not found in Supabase.' });
        setLoadingProduct(false);
        return;
      }

      setFormData({
        name: prod.name || '',
        slug: prod.slug || '',
        shortDescription: prod.short_description || '',
        fullDescription: prod.full_description || '',
        categoryId: prod.category_id || (catData && catData.length > 0 ? catData[0].id : ''),
        brand: prod.brand || "Imani's Collection",
        sku: prod.sku || '',
        regularPrice: prod.regular_price ? prod.regular_price.toString() : '0',
        salePrice: prod.sale_price ? prod.sale_price.toString() : '',
        totalStock: prod.total_stock ? prod.total_stock.toString() : '0',
        gender: prod.gender || 'Unisex',
        isCrazyDeal: Boolean(prod.is_crazy_deal),
        isNewArrival: Boolean(prod.is_new_arrival),
        isClearance: Boolean(prod.is_clearance),
        isBundleOffer: Boolean(prod.is_bundle_offer),
      });

      setMainImage(prod.main_image || '');
      setGalleryImages(prod.gallery_images || []);

      // Load Bundle & Save Quantity Discounts
      setEnableQuantityDiscounts(Boolean(prod.quantity_discounts_enabled));
      let loadedTiers: QuantityDiscountTier[] = [];
      if (Array.isArray(prod.quantity_discounts)) {
        loadedTiers = prod.quantity_discounts;
      } else if (typeof prod.quantity_discounts === 'string') {
        try {
          loadedTiers = JSON.parse(prod.quantity_discounts);
        } catch {
          loadedTiers = [];
        }
      }
      setQuantityTiers(loadedTiers.length > 0 ? loadedTiers : DEFAULT_QUANTITY_TIERS);

      // Parse Size Guide (Structured JSON or Legacy String)
      if (prod.size_guide) {
        try {
          const parsed = JSON.parse(prod.size_guide);
          if (parsed && typeof parsed === 'object') {
            setEnableSizeGuide(parsed.enabled !== false);
            if (Array.isArray(parsed.headers) && parsed.headers.length >= 4) {
              setSizeGuideHeaders([parsed.headers[0], parsed.headers[1], parsed.headers[2], parsed.headers[3]]);
            }
            if (Array.isArray(parsed.rows)) {
              setSizeMeasurements(parsed.rows);
            }
          }
        } catch {
          // Legacy string format
          setEnableSizeGuide(true);
          setSizeGuideHeaders(['Size', 'Chest', 'Length', 'Shoulder']);
          const parsedRows: SizeMeasurementRow[] = [];
          const lines = prod.size_guide.split('\n');
          lines.forEach((line: string) => {
            const parts = line.split(':');
            if (parts.length >= 2) {
              const size = parts[0].trim();
              const details = parts[1];
              const chestMatch = details.match(/Chest\s*([^,]+)/i);
              const lengthMatch = details.match(/Length\s*([^,]+)/i);
              const shoulderMatch = details.match(/Shoulder\s*([^,]+)/i);
              parsedRows.push({
                col0: size,
                col1: chestMatch ? chestMatch[1].trim() : '38"',
                col2: lengthMatch ? lengthMatch[1].trim() : '28"',
                col3: shoulderMatch ? shoulderMatch[1].trim() : '18"',
              });
            }
          });
          if (parsedRows.length > 0) setSizeMeasurements(parsedRows);
        }
      } else {
        setEnableSizeGuide(false);
        setSizeGuideHeaders(['Size', 'Chest', 'Length', 'Shoulder']);
        setSizeMeasurements([
          { col0: 'S', col1: '38"', col2: '27"', col3: '17"' },
          { col0: 'M', col1: '40"', col2: '28"', col3: '18"' },
          { col0: 'L', col1: '44"', col2: '29"', col3: '19"' },
        ]);
      }

      // Fetch Variants
      const { data: varData } = await supabase.from('product_variants').select('*').eq('product_id', productId);
      if (varData && varData.length > 0) {
        setVariants(
          varData.map((v: ProductVariant) => ({
            id: v.id,
            size: v.size || 'M',
            color: v.color || 'Standard',
            price: v.price ? v.price.toString() : prod.regular_price?.toString() || '1499',
            salePrice: v.sale_price ? v.sale_price.toString() : prod.sale_price?.toString() || '999',
            stock: v.stock ? v.stock.toString() : '10',
            sku: v.sku || '',
          }))
        );
      } else {
        setVariants([
          { size: 'S', color: 'Standard', price: prod.regular_price?.toString() || '1499', salePrice: prod.sale_price?.toString() || '999', stock: '10', sku: '' },
          { size: 'M', color: 'Standard', price: prod.regular_price?.toString() || '1499', salePrice: prod.sale_price?.toString() || '999', stock: '10', sku: '' },
          { size: 'L', color: 'Standard', price: prod.regular_price?.toString() || '1499', salePrice: prod.sale_price?.toString() || '999', stock: '10', sku: '' },
        ]);
      }

      setLoadingProduct(false);
    };

    if (productId) fetchData();
  }, [productId]);

  const handleMainImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setUploading(true);
    const uploadedUrl = await uploadImageToSupabase(files[0]);
    setMainImage(uploadedUrl);
    setUploading(false);
  };

  const handleGalleryUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setUploading(true);
    const newUrls: string[] = [];
    for (let i = 0; i < files.length; i++) {
      const url = await uploadImageToSupabase(files[i]);
      newUrls.push(url);
    }
    setGalleryImages([...galleryImages, ...newUrls]);
    setUploading(false);
  };

  const addVariantRow = () => {
    setVariants([
      ...variants,
      { size: 'XL', color: 'Navy', price: formData.regularPrice, salePrice: formData.salePrice, stock: '20', sku: '' },
    ]);
  };

  const removeVariantRow = (index: number) => {
    setVariants(variants.filter((_, i) => i !== index));
  };

  const updateVariantRow = (index: number, field: keyof CustomVariant, value: string) => {
    const updated = [...variants];
    updated[index][field] = value;
    setVariants(updated);
  };

  const addSizeMeasurementRow = () => {
    setSizeMeasurements([
      ...sizeMeasurements,
      { col0: 'XL', col1: '48"', col2: '30"', col3: '20"' },
    ]);
  };

  const removeSizeMeasurementRow = (index: number) => {
    setSizeMeasurements(sizeMeasurements.filter((_, i) => i !== index));
  };

  const updateSizeMeasurementRow = (index: number, field: keyof SizeMeasurementRow, value: string) => {
    const updated = [...sizeMeasurements];
    updated[index][field] = value;
    setSizeMeasurements(updated);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim()) return;

    setStatusMsg(null);
    setUploading(true);

    try {
      // Format Size Guide: if enabled, store structured JSON with custom headers & rows, otherwise null
      const formattedSizeGuide = enableSizeGuide
        ? JSON.stringify({
            enabled: true,
            headers: sizeGuideHeaders,
            rows: sizeMeasurements,
          })
        : null;

      // Update Main Product
      const { error: prodError } = await supabase
        .from('products')
        .update({
          name: formData.name,
          slug: formData.slug,
          short_description: formData.shortDescription,
          full_description: formData.fullDescription,
          size_guide: formattedSizeGuide,
          quantity_discounts_enabled: enableQuantityDiscounts,
          quantity_discounts: sanitizeTiersForSave(quantityTiers),
          category_id: formData.categoryId || null,
          brand: formData.brand,
          sku: formData.sku,
          regular_price: parseFloat(formData.regularPrice),
          sale_price: formData.salePrice ? parseFloat(formData.salePrice) : null,
          total_stock: parseInt(formData.totalStock),
          gender: formData.gender,
          main_image: mainImage,
          gallery_images: galleryImages,
          is_crazy_deal: formData.isCrazyDeal,
          is_new_arrival: formData.isNewArrival,
          is_clearance: formData.isClearance,
          is_bundle_offer: formData.isBundleOffer,
        })
        .eq('id', productId)
        .select('id')
        .single();

      if (prodError) throw prodError;

      // Update Product Variants
      await supabase.from('product_variants').delete().eq('product_id', productId);

      if (variants.length > 0) {
        const variantData: any[] = [];
        variants
          .filter((v) => v.size || v.color)
          .forEach((v) => {
            const regPrice = parseFloat(v.price) || parseFloat(formData.regularPrice) || 0;
            const salePrice = v.salePrice && v.salePrice.trim() !== '' ? parseFloat(v.salePrice) : (formData.salePrice ? parseFloat(formData.salePrice) : null);
            const stockVal = parseInt(v.stock, 10);
            const sanitizedReg = isNaN(regPrice) ? 0 : regPrice;
            const sanitizedSale = salePrice !== null && !isNaN(salePrice) ? salePrice : null;
            const sanitizedStock = isNaN(stockVal) ? 10 : stockVal;

            const splitColors = v.color ? v.color.split(',').map((c) => c.trim()).filter(Boolean) : [''];

            if (splitColors.length > 1) {
              splitColors.forEach((colName) => {
                variantData.push({
                  product_id: productId,
                  size: v.size || 'Standard',
                  color: colName,
                  sku: `${formData.sku || 'SKU'}-${v.size}-${colName.toUpperCase().replace(/\s+/g, '')}`,
                  price: sanitizedReg,
                  sale_price: sanitizedSale,
                  stock: sanitizedStock,
                  is_active: true,
                });
              });
            } else {
              variantData.push({
                product_id: productId,
                size: v.size || 'Standard',
                color: v.color || '',
                sku: v.sku || `${formData.sku || 'SKU'}-${v.size}-${(v.color || 'STD').toUpperCase().replace(/\s+/g, '')}`,
                price: sanitizedReg,
                sale_price: sanitizedSale,
                stock: sanitizedStock,
                is_active: true,
              });
            }
          });

        if (variantData.length > 0) {
          const { error: varErr } = await supabase.from('product_variants').insert(variantData);
          if (varErr) {
            console.error('Error inserting variants:', varErr);
            throw new Error(`Failed to save product variants: ${varErr.message}`);
          }
        }
      }

      // Auto-Sync into Meta Product Catalog Table
      try {
        const selectedCat = categories.find((c) => c.id === formData.categoryId);
        await supabase.from('facebook_catalog_items').upsert({
          id: formData.sku || productId,
          product_id: productId,
          title: formData.name,
          description: formData.shortDescription || formData.fullDescription || formData.name,
          availability: parseInt(formData.totalStock, 10) > 0 ? 'in stock' : 'out of stock',
          condition: 'new',
          price: parseFloat(formData.regularPrice) || 0,
          sale_price: formData.salePrice ? parseFloat(formData.salePrice) : null,
          currency: 'PKR',
          link: `https://imanis.pk/products/${formData.slug}`,
          image_link: mainImage || 'https://imanis.pk/og-image.png',
          brand: formData.brand || "Imani's Collection",
          fb_product_category: selectedCat?.name || 'Apparel & Accessories > Clothing',
          is_active: true,
          updated_at: new Date().toISOString(),
        }, { onConflict: 'id' });
      } catch (catalogSyncErr) {
        console.warn('Auto catalog sync note:', catalogSyncErr);
      }

      await triggerRevalidate(['/', '/shop', `/products/${formData.slug}`]);

      setStatusMsg({ type: 'success', text: 'Product updated successfully in Supabase & Meta Catalog!' });
      setTimeout(() => {
        router.push('/admin/products');
      }, 1000);
    } catch (err: any) {
      console.error(err);
      setStatusMsg({ type: 'error', text: err.message || 'Error updating product in Supabase' });
    } finally {
      setUploading(false);
    }
  };

  const mainCategories = categories.filter((c) => !c.parent_id);

  if (loadingProduct) {
    return (
      <div className="py-24 text-center text-xs text-gray-500 flex items-center justify-center gap-2">
        <div className="w-4 h-4 border-2 border-[#a63b7e] border-t-transparent rounded-full animate-spin" />
        Loading product details from Supabase...
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <button onClick={() => router.back()} className="p-2 text-gray-500 hover:text-gray-900 rounded-xl bg-white border border-gray-200">
          <ArrowLeft className="w-4 h-4" />
        </button>
        <div>
          <h1 className="text-xl font-bold text-gray-900 font-serif">Edit Product Details</h1>
          <p className="text-xs text-gray-500">Update product, category, size/color variants, and size guide.</p>
        </div>
      </div>

      {statusMsg && (
        <div className={`p-4 rounded-2xl border text-xs font-bold flex items-center gap-2 ${
          statusMsg.type === 'success' ? 'bg-green-50 border-green-200 text-green-700' : 'bg-red-50 border-red-200 text-red-700'
        }`}>
          {statusMsg.type === 'success' ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
          <span>{statusMsg.text}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6 text-xs">
        {/* 1. Basic Info & Category Selector */}
        <div className="bg-white p-6 rounded-3xl border border-gray-200 shadow-xs space-y-4">
          <h3 className="font-bold text-sm text-gray-900 font-serif">1. Basic Product Info</h3>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="font-bold text-gray-700 block mb-1">Product Title *</label>
              <input
                type="text"
                required
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                className="w-full px-3.5 py-2 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#a63b7e]"
              />
            </div>

            <div>
              <label className="font-bold text-gray-700 flex items-center gap-1 mb-1">
                <FolderTree className="w-3.5 h-3.5 text-[#a63b7e]" /> Store Category / Sub-Category *
              </label>
              <select
                required
                value={formData.categoryId}
                onChange={(e) => setFormData({ ...formData, categoryId: e.target.value })}
                className="w-full px-3.5 py-2 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#a63b7e] bg-white font-bold text-gray-900"
              >
                {mainCategories.map((m) => {
                  const subCats = categories.filter((c) => c.parent_id === m.id);
                  return (
                    <React.Fragment key={m.id}>
                      <option value={m.id} className="font-bold">{m.name}</option>
                      {subCats.map((sub) => (
                        <option key={sub.id} value={sub.id}>
                          &nbsp;&nbsp;↳ {sub.name} (Sub of {m.name})
                        </option>
                      ))}
                    </React.Fragment>
                  );
                })}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="font-bold text-gray-700 block mb-1">Regular Price (PKR) *</label>
              <input
                type="number"
                required
                value={formData.regularPrice}
                onChange={(e) => setFormData({ ...formData, regularPrice: e.target.value })}
                className="w-full px-3.5 py-2 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#a63b7e]"
              />
            </div>

            <div>
              <label className="font-bold text-gray-700 block mb-1">Sale Price (PKR)</label>
              <input
                type="number"
                value={formData.salePrice}
                onChange={(e) => setFormData({ ...formData, salePrice: e.target.value })}
                className="w-full px-3.5 py-2 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#a63b7e]"
              />
            </div>

            <div>
              <label className="font-bold text-gray-700 block mb-1">Total Stock Count *</label>
              <input
                type="number"
                required
                value={formData.totalStock}
                onChange={(e) => setFormData({ ...formData, totalStock: e.target.value })}
                className="w-full px-3.5 py-2 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#a63b7e]"
              />
            </div>
          </div>
        </div>

        {/* 2. Image Upload Section */}
        <div className="bg-white p-6 rounded-3xl border border-gray-200 shadow-xs space-y-4">
          <h3 className="font-bold text-sm text-gray-900 font-serif">2. Product Image Upload</h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div className="space-y-2">
              <label className="font-bold text-gray-700 block">Main Cover Image</label>
              <div className="flex items-center gap-4">
                <div className="relative w-24 h-28 rounded-2xl bg-gray-100 border border-gray-200 overflow-hidden shrink-0">
                  {mainImage && <img src={mainImage} alt="Main Preview" className="w-full h-full object-cover" />}
                </div>
                <div className="flex-1 space-y-2">
                  <label className="cursor-pointer inline-flex items-center gap-2 bg-gray-900 hover:bg-black text-white px-4 py-2 rounded-xl font-bold text-xs transition">
                    <Upload className="w-4 h-4" /> Upload Main Image File
                    <input type="file" accept="image/*" onChange={handleMainImageUpload} className="hidden" />
                  </label>
                  <input
                    type="url"
                    value={mainImage}
                    onChange={(e) => setMainImage(e.target.value)}
                    className="w-full px-3 py-1.5 border border-gray-300 rounded-lg text-xs"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <label className="font-bold text-gray-700 block">Gallery Images (Multiple)</label>
              <label className="cursor-pointer inline-flex items-center gap-2 bg-pink-50 text-[#a63b7e] border border-pink-200 hover:bg-pink-100 px-4 py-2 rounded-xl font-bold text-xs transition">
                <Plus className="w-4 h-4" /> Upload Gallery Images
                <input type="file" accept="image/*" multiple onChange={handleGalleryUpload} className="hidden" />
              </label>

              <div className="flex flex-wrap gap-2 pt-2">
                {galleryImages.map((url, idx) => (
                  <div key={idx} className="relative w-16 h-20 rounded-lg overflow-hidden border border-gray-200">
                    <img src={url} alt="Gallery" className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() => setGalleryImages(galleryImages.filter((_, i) => i !== idx))}
                      className="absolute top-0.5 right-0.5 p-0.5 bg-red-600 text-white rounded-full"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* 3. Advanced Size & Color Variants Builder */}
        <div className="bg-white p-6 rounded-3xl border border-gray-200 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-sm text-gray-900 font-serif">3. Advanced Size & Color Variants Builder</h3>
            <button
              type="button"
              onClick={addVariantRow}
              className="bg-gray-100 hover:bg-gray-200 text-gray-900 px-3.5 py-1.5 rounded-xl font-bold text-xs transition flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5 text-[#a63b7e]" /> Add Variant Row
            </button>
          </div>

          <div className="space-y-3">
            {variants.length === 0 ? (
              <div className="p-4 bg-gray-50 border border-dashed border-gray-300 rounded-2xl text-center space-y-2">
                <p className="text-xs text-gray-500 font-medium">No custom size/color variants added for this product yet.</p>
                <button
                  type="button"
                  onClick={addVariantRow}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#a63b7e] hover:bg-[#872b64] text-white rounded-xl font-bold text-xs shadow-sm transition"
                >
                  <Plus className="w-4 h-4" /> Add First Variant Row
                </button>
              </div>
            ) : (
              variants.map((v, i) => (
                <div key={i} className="flex flex-wrap items-center gap-3 p-3 bg-gray-50 rounded-2xl border border-gray-200">
                  <div className="w-32">
                    <label className="text-[10px] font-bold text-gray-500 block">Size (Custom / Select)</label>
                    <input
                      type="text"
                      list="standard-size-list"
                      value={v.size}
                      onChange={(e) => updateVariantRow(i, 'size', e.target.value)}
                      placeholder="e.g. 5 Year, S, 32"
                      className="w-full px-2.5 py-1 border border-gray-300 rounded-lg text-xs bg-white font-bold text-gray-900"
                    />
                  </div>

                  <div className="w-36">
                    <label className="text-[10px] font-bold text-gray-500 block">Color (Comma-separated)</label>
                    <input
                      type="text"
                      value={v.color}
                      onChange={(e) => updateVariantRow(i, 'color', e.target.value)}
                      placeholder="e.g. White, Red, Black"
                      className="w-full px-2.5 py-1 border border-gray-300 rounded-lg text-xs bg-white font-medium"
                    />
                  </div>

                  <div className="w-24">
                    <label className="text-[10px] font-bold text-gray-500 block">Stock</label>
                    <input
                      type="number"
                      value={v.stock}
                      onChange={(e) => updateVariantRow(i, 'stock', e.target.value)}
                      className="w-full px-2.5 py-1 border border-gray-300 rounded-lg text-xs bg-white font-bold text-gray-900"
                    />
                  </div>

                  <div className="w-28">
                    <label className="text-[10px] font-bold text-gray-500 block">Variant Sale Price (PKR)</label>
                    <input
                      type="number"
                      value={v.salePrice}
                      onChange={(e) => updateVariantRow(i, 'salePrice', e.target.value)}
                      className="w-full px-2.5 py-1 border border-gray-300 rounded-lg text-xs bg-white font-bold text-[#a63b7e]"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => removeVariantRow(i)}
                    className="p-1.5 text-gray-400 hover:text-red-600 mt-4 transition"
                    title="Remove Variant"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        {/* 4. Structured Size Guide Measurement Chart Builder */}
        <div className="bg-white p-6 rounded-3xl border border-gray-200 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-100 pb-4">
            <div>
              <h3 className="font-bold text-sm text-gray-900 font-serif flex items-center gap-1.5">
                <Ruler className="w-4 h-4 text-[#a63b7e]" /> 4. Custom Size Guide Measurement Chart Builder
              </h3>
              <p className="text-[11px] text-gray-500">Structured measurements rendered inside the storefront Size Guide modal window.</p>
            </div>

            {/* ON / OFF Toggle Switch */}
            <div className="flex items-center gap-3">
              <span className={`text-xs font-extrabold px-2.5 py-1 rounded-full transition-colors ${
                enableSizeGuide ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'
              }`}>
                {enableSizeGuide ? 'Size Guide: ON' : 'Size Guide: OFF'}
              </span>
              <button
                type="button"
                onClick={() => setEnableSizeGuide(!enableSizeGuide)}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                  enableSizeGuide ? 'bg-[#a63b7e]' : 'bg-gray-300'
                }`}
                title={enableSizeGuide ? 'Turn OFF Size Guide' : 'Turn ON Size Guide'}
              >
                <span
                  className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                    enableSizeGuide ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          </div>

          {enableSizeGuide ? (
            <div className="space-y-4 pt-1">
              {/* Customizable Column Header Names Bar */}
              <div className="p-3.5 bg-gradient-to-r from-pink-50/70 via-purple-50/40 to-white rounded-2xl border border-pink-100 space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-[10px] font-extrabold uppercase tracking-wider text-[#a63b7e] block">
                    Customize Measurement Column Header Titles
                  </label>
                  <span className="text-[10px] text-gray-400 font-medium">Click any title to edit</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {sizeGuideHeaders.map((header, idx) => (
                    <div key={idx}>
                      <span className="text-[9px] text-gray-500 font-bold block mb-0.5">Column {idx + 1} Name</span>
                      <input
                        type="text"
                        value={header}
                        onChange={(e) => {
                          const newHeaders = [...sizeGuideHeaders] as [string, string, string, string];
                          newHeaders[idx] = e.target.value;
                          setSizeGuideHeaders(newHeaders);
                        }}
                        className="w-full px-2.5 py-1.5 border border-pink-200 rounded-xl text-xs bg-white font-bold text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#a63b7e]"
                        placeholder={`Column ${idx + 1}`}
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* Rows List */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-gray-700">Size Measurement Rows</span>
                  <button
                    type="button"
                    onClick={addSizeMeasurementRow}
                    className="bg-pink-50 text-[#a63b7e] hover:bg-pink-100 px-3.5 py-1.5 rounded-xl font-bold text-xs transition flex items-center gap-1 border border-pink-200"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Size Measurement Row
                  </button>
                </div>

                {sizeMeasurements.map((m, i) => (
                  <div key={i} className="flex flex-wrap items-center gap-3 p-3 bg-gray-50 rounded-2xl border border-gray-200">
                    <div className="w-32">
                      <label className="text-[10px] font-bold text-gray-500 block truncate">{sizeGuideHeaders[0] || 'Size'}</label>
                      <input
                        type="text"
                        list="standard-size-list"
                        value={m.col0}
                        onChange={(e) => updateSizeMeasurementRow(i, 'col0', e.target.value)}
                        placeholder="e.g. 5 Year, S, 32"
                        className="w-full px-2.5 py-1.5 border border-gray-300 rounded-lg text-xs bg-white font-bold text-gray-900"
                      />
                    </div>

                    <div className="w-28">
                      <label className="text-[10px] font-bold text-gray-500 block truncate">{sizeGuideHeaders[1] || 'Chest'}</label>
                      <input
                        type="text"
                        value={m.col1}
                        onChange={(e) => updateSizeMeasurementRow(i, 'col1', e.target.value)}
                        placeholder="e.g. 38&quot;"
                        className="w-full px-2.5 py-1.5 border border-gray-300 rounded-lg text-xs bg-white"
                      />
                    </div>

                    <div className="w-28">
                      <label className="text-[10px] font-bold text-gray-500 block truncate">{sizeGuideHeaders[2] || 'Length'}</label>
                      <input
                        type="text"
                        value={m.col2}
                        onChange={(e) => updateSizeMeasurementRow(i, 'col2', e.target.value)}
                        placeholder="e.g. 28&quot;"
                        className="w-full px-2.5 py-1.5 border border-gray-300 rounded-lg text-xs bg-white"
                      />
                    </div>

                    <div className="w-28">
                      <label className="text-[10px] font-bold text-gray-500 block truncate">{sizeGuideHeaders[3] || 'Shoulder'}</label>
                      <input
                        type="text"
                        value={m.col3}
                        onChange={(e) => updateSizeMeasurementRow(i, 'col3', e.target.value)}
                        placeholder="e.g. 18&quot;"
                        className="w-full px-2.5 py-1.5 border border-gray-300 rounded-lg text-xs bg-white"
                      />
                    </div>

                    <button
                      type="button"
                      onClick={() => removeSizeMeasurementRow(i)}
                      className="p-1.5 text-gray-400 hover:text-red-600 mt-4 transition"
                      title="Remove Row"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="p-5 bg-gray-50 rounded-2xl border border-dashed border-gray-300 text-center space-y-1">
              <p className="text-xs font-bold text-gray-700">Size Guide is currently turned OFF for this product</p>
              <p className="text-[11px] text-gray-500">The "Size Guide" button will not appear on the storefront product page.</p>
            </div>
          )}
        </div>

        {/* 5. Bundle & Save Multi-Quantity Discounts */}
        <QuantityDiscountsBuilder
          enabled={enableQuantityDiscounts}
          setEnabled={setEnableQuantityDiscounts}
          tiers={quantityTiers}
          setTiers={setQuantityTiers}
          baseUnitPrice={parseFloat(formData.salePrice) || parseFloat(formData.regularPrice) || 0}
        />

        {/* 6. Promotional Badges & Submit */}
        <div className="bg-white p-6 rounded-3xl border border-gray-200 shadow-xs space-y-4">
          <h3 className="font-bold text-sm text-gray-900 font-serif">6. Promotional Badges &amp; Tags</h3>

          <div className="flex flex-wrap gap-4 font-semibold text-gray-700">
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={formData.isCrazyDeal} onChange={(e) => setFormData({ ...formData, isCrazyDeal: e.target.checked })} />
              <span>Crazy Deal Badge</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={formData.isNewArrival} onChange={(e) => setFormData({ ...formData, isNewArrival: e.target.checked })} />
              <span>New Arrival Badge</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={formData.isClearance} onChange={(e) => setFormData({ ...formData, isClearance: e.target.checked })} />
              <span>Clearance Badge</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={formData.isBundleOffer} onChange={(e) => setFormData({ ...formData, isBundleOffer: e.target.checked })} />
              <span>Bundle Offer Badge</span>
            </label>
          </div>

          <button
            type="submit"
            disabled={uploading}
            className="w-full bg-[#a63b7e] hover:bg-[#872b64] text-white py-3.5 rounded-2xl font-extrabold text-sm shadow-xl shadow-pink-200 transition flex items-center justify-center gap-2"
          >
            <Save className="w-4 h-4" /> {uploading ? 'Updating & Syncing Supabase...' : 'Save Product Changes'}
          </button>
        </div>

        {/* Global Standard Size Suggestions Datalist for Custom Sizes */}
        <datalist id="standard-size-list">
          <option value="XS" />
          <option value="S" />
          <option value="M" />
          <option value="L" />
          <option value="XL" />
          <option value="2XL" />
          <option value="3XL" />
          <option value="1 Year" />
          <option value="2 Years" />
          <option value="3 Years" />
          <option value="4 Years" />
          <option value="5 Years" />
          <option value="6 Years" />
          <option value="7-8 Years" />
          <option value="9-10 Years" />
          <option value="Free Size" />
          <option value="Standard" />
        </datalist>
      </form>
    </div>
  );
}
