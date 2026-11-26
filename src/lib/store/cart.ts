import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { Product, ProductVariant, CartItem, CartBundleInfo } from '@/types';
import { supabase } from '@/lib/supabase/client';

export interface ShippingConfig {
  free_shipping_threshold: number;
  shipping_fee: number;
}

export interface PendingSpinCoupon {
  code: string;
  label: string;
  description: string;
  expiresAt?: string;
}

interface CartStore {
  items: CartItem[];
  isOpen: boolean;
  couponCode: string | null;
  discountAmount: number;
  shippingOverride: number | null;
  couponGiftLabel: string | null;
  pendingSpinCoupon: PendingSpinCoupon | null;
  shippingConfig: ShippingConfig;
  setShippingConfig: (config: ShippingConfig) => void;
  loadShippingConfig: () => Promise<ShippingConfig>;
  openCart: () => void;
  closeCart: () => void;
  toggleCart: () => void;
  setIsOpen: (isOpen: boolean) => void;
  addItem: (product: Product, quantity?: number, selectedSize?: string, selectedColor?: string, variant?: ProductVariant) => void;
  addBundleItem: (product: Product, bundleInfo: CartBundleInfo) => void;
  removeItem: (id?: string) => void;
  updateQuantity: (id?: string, quantity?: number) => void;
  applyCoupon: (
    code: string,
    discount: number,
    options?: { shippingOverride?: number | null; giftLabel?: string | null }
  ) => void;
  setPendingSpinCoupon: (prize: PendingSpinCoupon | null) => void;
  removeCoupon: () => void;
  clearCart: () => void;
  getTotalItems: () => number;
  getSubtotal: () => number;
  getTotal: () => number;
}

export const useCartStore = create<CartStore>()(
  persist(
    (set, get) => ({
      items: [],
      isOpen: false,
      couponCode: null,
      discountAmount: 0,
      shippingOverride: null,
      couponGiftLabel: null,
      pendingSpinCoupon: null,
      shippingConfig: {
        free_shipping_threshold: 2999,
        shipping_fee: 200,
      },

      setShippingConfig: (config) => set({ shippingConfig: config }),

      loadShippingConfig: async () => {
        try {
          const { data } = await supabase
            .from('store_settings')
            .select('value')
            .eq('key', 'general')
            .single();

          if (data?.value) {
            const config: ShippingConfig = {
              free_shipping_threshold: Number(data.value.free_shipping_threshold) || 2999,
              shipping_fee: Number(data.value.shipping_fee ?? 200),
            };
            set({ shippingConfig: config });
            return config;
          }
        } catch (err) {
          console.warn('Could not load dynamic shipping settings:', err);
        }
        return get().shippingConfig;
      },

      openCart: () => set({ isOpen: true }),
      closeCart: () => set({ isOpen: false }),
      toggleCart: () => set((state) => ({ isOpen: !state.isOpen })),
      setIsOpen: (isOpen) => set({ isOpen }),

      addItem: (product, quantity = 1, selectedSize, selectedColor, variant) => {
        const items = get().items;
        const itemId = `${product.id}-${selectedSize || 'default'}-${selectedColor || 'default'}`;

        const existingIndex = items.findIndex(
          (item) => (item.id || `${item.product.id}-${item.selectedSize || 'default'}-${item.selectedColor || 'default'}`) === itemId
        );

        if (existingIndex > -1) {
          const updatedItems = [...items];
          updatedItems[existingIndex].quantity += quantity;
          set({ items: updatedItems, isOpen: true });
        } else {
          set({
            items: [
              ...items,
              {
                id: itemId,
                product,
                variant,
                quantity,
                selectedSize,
                selectedColor,
              },
            ],
            isOpen: true,
          });
        }
      },

      addBundleItem: (product, bundleInfo) => {
        const items = get().items;
        const selectionSig = bundleInfo.selections.map((s) => `${s.size}:${s.color || 'Std'}`).join('|');
        const itemId = `${product.id}-bundle-${bundleInfo.tierQuantity}-${selectionSig}`;
        const formattedSummary = bundleInfo.selections
          .map((s) => `#${s.slotIndex}: ${s.size}${s.color && s.color !== 'Standard' ? `/${s.color}` : ''}`)
          .join(', ');

        const existingIndex = items.findIndex((item) => item.id === itemId);
        if (existingIndex > -1) {
          const updatedItems = [...items];
          updatedItems[existingIndex].quantity += 1;
          set({ items: updatedItems, isOpen: true });
        } else {
          set({
            items: [
              ...items,
              {
                id: itemId,
                product,
                quantity: 1,
                selectedSize: formattedSummary,
                selectedColor: `${bundleInfo.tierLabel} (${bundleInfo.discountBadge})`,
                bundleInfo,
              },
            ],
            isOpen: true,
          });
        }
      },

      removeItem: (id) => {
        if (!id) return;
        set({
          items: get().items.filter((item) => item.id !== id && `${item.product.id}-${item.selectedSize || 'default'}-${item.selectedColor || 'default'}` !== id),
        });
      },

      updateQuantity: (id, quantity = 1) => {
        if (!id || quantity <= 0) return;
        set({
          items: get().items.map((item) =>
            (item.id === id || `${item.product.id}-${item.selectedSize || 'default'}-${item.selectedColor || 'default'}` === id)
              ? { ...item, quantity }
              : item
          ),
        });
      },

      applyCoupon: (code, discount, options) =>
        set({
          couponCode: code,
          discountAmount: discount,
          shippingOverride: options?.shippingOverride ?? null,
          couponGiftLabel: options?.giftLabel ?? null,
        }),
      setPendingSpinCoupon: (prize) => set({ pendingSpinCoupon: prize }),
      removeCoupon: () => set({ couponCode: null, discountAmount: 0, shippingOverride: null, couponGiftLabel: null }),

      clearCart: () =>
        set({
          items: [],
          couponCode: null,
          discountAmount: 0,
          shippingOverride: null,
          couponGiftLabel: null,
        }),

      getTotalItems: () => {
        return get().items.reduce((total, item) => total + item.quantity, 0);
      },

      getSubtotal: () => {
        return get().items.reduce((total, item) => {
          const price = item.bundleInfo
            ? item.bundleInfo.bundlePrice
            : item.variant?.sale_price || item.variant?.price || item.product.sale_price || item.product.regular_price;
          return total + price * item.quantity;
        }, 0);
      },

      getTotal: () => {
        const subtotal = get().getSubtotal();
        return Math.max(0, subtotal - get().discountAmount);
      },
    }),
    {
      name: 'imanis-cart-storage',
    }
  )
);
