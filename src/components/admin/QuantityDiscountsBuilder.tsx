'use client';

import React from 'react';
import { Layers, Plus, Trash2, Sparkles, Tag } from 'lucide-react';
import { QuantityDiscountTier } from '@/types';
import {
  DEFAULT_QUANTITY_TIERS,
  calculateTierBundlePricing,
  formatTierBadge,
} from '@/lib/quantityDiscounts';

interface QuantityDiscountsBuilderProps {
  enabled: boolean;
  setEnabled: (val: boolean) => void;
  tiers: QuantityDiscountTier[];
  setTiers: React.Dispatch<React.SetStateAction<QuantityDiscountTier[]>>;
  baseUnitPrice: number;
}

export default function QuantityDiscountsBuilder({
  enabled,
  setEnabled,
  tiers,
  setTiers,
  baseUnitPrice,
}: QuantityDiscountsBuilderProps) {
  const safeUnit = Math.max(0, Number(baseUnitPrice) || 0);

  const handleAddTier = () => {
    const maxQty = tiers.reduce((m, t) => Math.max(m, Number(t.quantity) || 1), 1);
    const nextQty = Math.max(2, maxQty + 1);
    const nextPct = nextQty === 2 ? 4 : nextQty === 3 ? 7 : nextQty === 4 ? 10 : Math.min(50, nextQty * 3);

    setTiers([
      ...tiers,
      {
        id: `tier-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        quantity: nextQty,
        discount_type: 'percentage',
        discount_value: nextPct,
        badge_text: nextQty >= 4 ? 'Best Value' : '',
        is_active: true,
      },
    ]);
  };

  const handleLoadPresets = () => {
    setTiers(
      DEFAULT_QUANTITY_TIERS.map((t, i) => ({
        ...t,
        id: `tier-preset-${Date.now()}-${i}`,
      }))
    );
  };

  const updateTier = (index: number, patch: Partial<QuantityDiscountTier>) => {
    setTiers((prev) => prev.map((t, i) => (i === index ? { ...t, ...patch } : t)));
  };

  const removeTier = (index: number) => {
    setTiers((prev) => prev.filter((_, i) => i !== index));
  };

  return (
    <div className="bg-white p-6 rounded-3xl border border-gray-200 shadow-xs space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-100 pb-4">
        <div>
          <h3 className="font-bold text-sm text-gray-900 font-serif flex items-center gap-1.5">
            <Layers className="w-4 h-4 text-[#a63b7e]" /> 5. Bundle &amp; Save — Multi-Quantity Discounts (Buy 2, 3, 4, 5+)
          </h3>
          <p className="text-[11px] text-gray-500">
            Let customers buy 2, 3, 4, or more pieces together at % OFF or Rs. OFF with per-item Size &amp; Color pickers.
          </p>
        </div>

        {/* ON / OFF Toggle Switch */}
        <div className="flex items-center gap-3">
          <span
            className={`text-xs font-extrabold px-2.5 py-1 rounded-full transition-colors ${
              enabled ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'
            }`}
          >
            {enabled ? 'Bundle Tiers: ON' : 'Bundle Tiers: OFF'}
          </span>
          <button
            type="button"
            onClick={() => {
              const next = !enabled;
              setEnabled(next);
              if (next && tiers.length === 0) {
                handleLoadPresets();
              }
            }}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
              enabled ? 'bg-[#a63b7e]' : 'bg-gray-300'
            }`}
            title={enabled ? 'Turn OFF Quantity Discounts' : 'Turn ON Quantity Discounts'}
          >
            <span
              className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
                enabled ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>
      </div>

      {enabled ? (
        <div className="space-y-4 pt-1">
          <div className="flex flex-wrap items-center justify-between gap-2 p-3 bg-gradient-to-r from-pink-50/70 via-purple-50/40 to-white rounded-2xl border border-pink-100">
            <div className="text-[11px] text-gray-700 font-semibold flex items-center gap-1.5">
              <Tag className="w-3.5 h-3.5 text-[#a63b7e]" />
              <span>
                Base Unit Price Preview: <strong className="text-gray-900">Rs. {safeUnit.toLocaleString()}</strong> / item
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleLoadPresets}
                className="bg-white hover:bg-pink-50 text-gray-700 border border-gray-200 px-3 py-1.5 rounded-xl font-bold text-xs transition flex items-center gap-1"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-500" /> Load Presets (Buy 2 / 3 / 4)
              </button>
              <button
                type="button"
                onClick={handleAddTier}
                className="bg-pink-50 text-[#a63b7e] hover:bg-pink-100 px-3.5 py-1.5 rounded-xl font-bold text-xs transition flex items-center gap-1 border border-pink-200"
              >
                <Plus className="w-3.5 h-3.5" /> Add Tier Row
              </button>
            </div>
          </div>

          {tiers.length === 0 ? (
            <div className="p-5 bg-gray-50 border border-dashed border-gray-300 rounded-2xl text-center space-y-2">
              <p className="text-xs text-gray-600 font-semibold">No quantity tiers added yet.</p>
              <button
                type="button"
                onClick={handleLoadPresets}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#a63b7e] hover:bg-[#872b64] text-white rounded-xl font-bold text-xs shadow-sm"
              >
                <Plus className="w-4 h-4" /> Load Buy 2 / 3 / 4 Presets
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              {tiers.map((tier, idx) => {
                const origTotal = safeUnit * Math.max(2, Number(tier.quantity) || 2);
                const { finalPrice } = calculateTierBundlePricing(origTotal, tier);
                const badgePreview = formatTierBadge(tier);

                return (
                  <div
                    key={tier.id}
                    className={`p-3.5 rounded-2xl border transition flex flex-wrap items-center gap-3 ${
                      tier.is_active ? 'bg-gray-50 border-gray-200' : 'bg-gray-100/60 border-gray-200 opacity-60'
                    }`}
                  >
                    {/* Quantity */}
                    <div className="w-24">
                      <label className="text-[10px] font-bold text-gray-500 block">Buy Qty *</label>
                      <input
                        type="number"
                        min={2}
                        max={99}
                        value={tier.quantity || ''}
                        onChange={(e) => {
                          const raw = e.target.value;
                          updateTier(idx, { quantity: raw === '' ? (0 as number) : Number(raw) });
                        }}
                        onBlur={(e) => {
                          const val = Math.max(2, Math.min(99, Math.floor(Number(e.target.value) || 2)));
                          updateTier(idx, { quantity: val });
                        }}
                        className="w-full px-2.5 py-1.5 border border-gray-300 rounded-lg text-xs bg-white font-extrabold text-gray-900"
                      />
                    </div>

                    {/* Discount Type */}
                    <div className="w-36">
                      <label className="text-[10px] font-bold text-gray-500 block">Discount Type</label>
                      <select
                        value={tier.discount_type}
                        onChange={(e) =>
                          updateTier(idx, {
                            discount_type: e.target.value as 'percentage' | 'fixed_amount',
                          })
                        }
                        className="w-full px-2.5 py-1.5 border border-gray-300 rounded-lg text-xs bg-white font-bold text-gray-900"
                      >
                        <option value="percentage">% Percentage OFF</option>
                        <option value="fixed_amount">Rs. Fixed OFF</option>
                      </select>
                    </div>

                    {/* Discount Value */}
                    <div className="w-28">
                      <label className="text-[10px] font-bold text-gray-500 block">
                        {tier.discount_type === 'percentage' ? 'Percent (%)' : 'Off Price (Rs.)'}
                      </label>
                      <input
                        type="number"
                        min={0}
                        step={tier.discount_type === 'percentage' ? '0.5' : '1'}
                        placeholder="0"
                        value={tier.discount_value === 0 ? '' : tier.discount_value}
                        onChange={(e) => {
                          const raw = e.target.value;
                          updateTier(idx, {
                            discount_value: raw === '' ? 0 : Math.max(0, Number(raw) || 0),
                          });
                        }}
                        className="w-full px-2.5 py-1.5 border border-gray-300 rounded-lg text-xs bg-white font-extrabold text-[#a63b7e]"
                      />
                    </div>

                    {/* Optional Ribbon Badge */}
                    <div className="w-36">
                      <label className="text-[10px] font-bold text-gray-500 block">Highlight Badge (Optional)</label>
                      <input
                        type="text"
                        placeholder="e.g. Best Value"
                        value={tier.badge_text || ''}
                        onChange={(e) => updateTier(idx, { badge_text: e.target.value })}
                        className="w-full px-2.5 py-1.5 border border-gray-300 rounded-lg text-xs bg-white font-semibold"
                      />
                    </div>

                    {/* Live Calculated Price Preview */}
                    <div className="flex-1 min-w-[150px] bg-white px-3 py-1.5 rounded-xl border border-pink-100">
                      <span className="text-[10px] text-gray-500 font-bold block">
                        Buy {tier.quantity} ({badgePreview})
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-extrabold text-gray-900">
                          Rs. {finalPrice.toLocaleString()}
                        </span>
                        <span className="text-[10px] text-gray-400 line-through">
                          Rs. {origTotal.toLocaleString()}
                        </span>
                      </div>
                    </div>

                    {/* Active + Delete */}
                    <div className="flex items-center gap-2 mt-3 sm:mt-0">
                      <label className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-gray-200 cursor-pointer text-[11px] font-bold">
                        <input
                          type="checkbox"
                          checked={tier.is_active}
                          onChange={(e) => updateTier(idx, { is_active: e.target.checked })}
                          className="text-[#a63b7e]"
                        />
                        <span>On</span>
                      </label>

                      <button
                        type="button"
                        onClick={() => removeTier(idx)}
                        className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition"
                        title="Delete Tier"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="p-5 bg-gray-50 rounded-2xl border border-dashed border-gray-300 text-center space-y-1">
          <p className="text-xs font-bold text-gray-700">Bundle &amp; Save Quantity Discounts are turned OFF</p>
          <p className="text-[11px] text-gray-500">
            Customers will see the standard single-item selector on this product page. Toggle ON above to offer Buy 2, 3, 4+ discounts.
          </p>
        </div>
      )}
    </div>
  );
}
