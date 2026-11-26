'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  Sparkles,
  Save,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Users,
  Mail,
  Phone,
  Clock,
  ShieldAlert,
  Loader2,
  Gift,
  Download,
  Search,
  CheckCircle2,
  Ban,
  Trophy,
  Palette,
  Power,
} from 'lucide-react';
import { supabase } from '@/lib/supabase/client';

export interface PopupSettingsData {
  is_enabled: boolean;
  active_popup_type?: 'welcome' | 'spin' | 'none';
  delay_seconds: number;
  headline: string;
  description: string;
  button_text: string;
  discount_badge_text: string;
  require_whatsapp: boolean;
  frequency_days: number;
}

export interface SpinWheelSettingsData {
  is_enabled: boolean;
  delay_seconds: number;
  badge_text: string;
  headline: string;
  subheadline: string;
  button_text: string;
  footer_note: string;
  coupon_prefix: string;
  expiry_hours: number;
  max_spins_per_ip_per_day: number;
  primary_color: string;
  secondary_color: string;
  accent_gold_color: string;
  brand_label?: string;
  show_brand_logo?: boolean;
  hub_text?: string;
  name_placeholder?: string;
  email_placeholder?: string;
  phone_placeholder?: string;
  congrats_title?: string;
  congrats_subtitle?: string;
  redeem_button_text?: string;
  daily_limit_note?: string;
  later_button_text?: string;
  slice_light_color?: string;
}

export interface SpinSegmentAdmin {
  id: string;
  sort_order: number;
  label: string;
  win_title: string;
  win_description: string;
  icon_type: string;
  reward_type: 'fixed_amount' | 'percentage' | 'free_shipping' | 'flat_shipping' | 'free_gift';
  discount_value: number;
  min_spend: number;
  max_discount?: number | null;
  probability_weight: number;
  is_zero_chance: boolean;
  is_jackpot: boolean;
  slice_color?: string | null;
  text_color?: string | null;
  is_active: boolean;
}

export interface SpinEntryItem {
  id: string;
  spin_date: string;
  customer_name: string;
  email: string;
  phone: string;
  prize_label: string;
  reward_type: string;
  coupon_code: string;
  created_at: string;
}

export interface SubscriberItem {
  id: string;
  email: string;
  whatsapp_number?: string | null;
  source?: string | null;
  created_at: string;
}

interface AdminPopupManagerTabProps {
  popupSettings: PopupSettingsData;
  setPopupSettings: React.Dispatch<React.SetStateAction<PopupSettingsData>>;
  savingPopup: boolean;
  handleSavePopupSettings: (e: React.FormEvent) => Promise<void>;
  subscribers: SubscriberItem[];
  subscriberSearch: string;
  setSubscriberSearch: (val: string) => void;
  setShowDeleteAllModal: (val: boolean) => void;
  setDeleteConfirmSub: (sub: SubscriberItem | null) => void;
  showToast: (msg: string, type?: 'success' | 'error') => void;
}

const DEFAULT_SPIN_SETTINGS: SpinWheelSettingsData = {
  is_enabled: false,
  delay_seconds: 2,
  badge_text: 'SPIN & WIN',
  headline: 'Spin & Win Exclusive Rewards!',
  subheadline: 'Enter your genuine details below for 1 free daily spin & instant gift codes.',
  button_text: 'Spin Now',
  footer_note: '1 Free Spin Daily • Valid 24 Hours • Verified Details Required',
  coupon_prefix: 'IMN',
  expiry_hours: 24,
  max_spins_per_ip_per_day: 3,
  primary_color: '#a63b7e',
  secondary_color: '#4a1236',
  accent_gold_color: '#f59e0b',
  brand_label: "Imani's COLLECTION",
  show_brand_logo: true,
  hub_text: 'SPIN',
  name_placeholder: 'Your Full Name (e.g. Mrs. Imran)',
  email_placeholder: 'Email Address (e.g. name@gmail.com)',
  phone_placeholder: '03XX XXXXXXX',
  congrats_title: 'Congratulations!',
  congrats_subtitle: 'You won',
  redeem_button_text: 'Redeem & Shop Now',
  daily_limit_note: '1 Daily Free Spin Used • Come back tomorrow for another spin!',
  later_button_text: "I'll use it later",
  slice_light_color: '#fff5f8',
};

export default function AdminPopupManagerTab({
  popupSettings,
  setPopupSettings,
  savingPopup,
  handleSavePopupSettings,
  subscribers,
  subscriberSearch,
  setSubscriberSearch,
  setShowDeleteAllModal,
  setDeleteConfirmSub,
  showToast,
}: AdminPopupManagerTabProps) {
  const [subTab, setSubTab] = useState<'spin' | 'welcome' | 'leads'>('spin');
  const [activeMode, setActiveMode] = useState<'welcome' | 'spin' | 'none'>(
    popupSettings.active_popup_type || (popupSettings.is_enabled ? 'welcome' : 'none')
  );
  const [spinSettings, setSpinSettings] = useState<SpinWheelSettingsData>(DEFAULT_SPIN_SETTINGS);
  const [segments, setSegments] = useState<SpinSegmentAdmin[]>([]);
  const [spinEntries, setSpinEntries] = useState<SpinEntryItem[]>([]);
  const [loadingSpin, setLoadingSpin] = useState(true);
  const [savingSpin, setSavingSpin] = useState(false);
  const [switchingMode, setSwitchingMode] = useState(false);
  const [leadSearch, setLeadSearch] = useState('');
  const [deletingLeadId, setDeletingLeadId] = useState<string | null>(null);
  const [confirmClearLeads, setConfirmClearLeads] = useState(false);

  const [resettingCookie, setResettingCookie] = useState(false);

  const loadSpinAdminData = async () => {
    setLoadingSpin(true);
    try {
      const res = await fetch('/api/admin/spin-wheel', {
        cache: 'no-store',
        headers: { 'x-admin-session': 'authenticated' },
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        showToast(data.message || 'Failed to load Spin & Win database settings', 'error');
        return;
      }
      if (data.popupSettings) {
        const mode: 'welcome' | 'spin' | 'none' =
          data.popupSettings.active_popup_type || (data.popupSettings.is_enabled ? 'welcome' : 'none');
        setActiveMode(mode);
        setPopupSettings((prev) => ({
          ...prev,
          ...data.popupSettings,
          active_popup_type: mode,
        }));
      }
      if (data.spinSettings) {
        setSpinSettings({ ...DEFAULT_SPIN_SETTINGS, ...data.spinSettings });
      }
      setSegments(data.segments || []);
      setSpinEntries(data.entries || []);
    } catch (err) {
      console.error('Failed to load spin wheel admin data:', err);
      showToast('Network error loading Spin & Win settings', 'error');
    } finally {
      setLoadingSpin(false);
    }
  };

  const handleResetTestCookie = async () => {
    setResettingCookie(true);
    try {
      const res = await fetch('/api/popup/reset-seen', { method: 'POST' });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.message || 'Reset failed');
      showToast('Browser popup cooldown cleared! Open the storefront to preview live changes.');
    } catch (err: any) {
      showToast(err.message || 'Failed to clear popup test cookie', 'error');
    } finally {
      setResettingCookie(false);
    }
  };

  useEffect(() => {
    loadSpinAdminData();
  }, []);

  // Mutual exclusive mode switch (only 1 active on storefront at a time, or None)
  const handleSelectMode = async (newMode: 'welcome' | 'spin' | 'none') => {
    setSwitchingMode(true);
    try {
      const res = await fetch('/api/admin/spin-wheel', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-session': 'authenticated',
        },
        body: JSON.stringify({ activePopupType: newMode }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.message || 'Failed switching popup mode');

      setActiveMode(newMode);
      setPopupSettings((prev) => ({
        ...prev,
        active_popup_type: newMode,
        is_enabled: newMode === 'welcome',
      }));
      setSpinSettings((prev) => ({ ...prev, is_enabled: newMode === 'spin' }));

      const label =
        newMode === 'spin'
          ? 'Spin & Win Wheel Popup is now LIVE (Welcome Popup disabled).'
          : newMode === 'welcome'
          ? 'Previous Welcome Offer Popup is now LIVE (Spin Wheel disabled).'
          : 'All Storefront Popups are now DISABLED.';
      showToast(label, 'success');
    } catch (err: any) {
      showToast(err.message || 'Failed switching popup mode', 'error');
    } finally {
      setSwitchingMode(false);
    }
  };

  const handleSaveSpinConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (segments.filter((s) => s.is_active).length < 2) {
      showToast('Please keep at least 2 active wheel slices.', 'error');
      return;
    }

    const eligibleWeights = segments
      .filter((s) => s.is_active && !s.is_zero_chance)
      .reduce((sum, s) => sum + Number(s.probability_weight || 0), 0);

    if (eligibleWeights <= 0) {
      showToast('At least one active slice must have probability > 0% (not ticked 0%).', 'error');
      return;
    }

    setSavingSpin(true);
    try {
      const res = await fetch('/api/admin/spin-wheel', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-session': 'authenticated',
        },
        body: JSON.stringify({
          activePopupType: activeMode,
          spinSettings,
          segments,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.message || 'Save failed');

      if (data.segments) {
        setSegments(data.segments);
      }
      showToast('Spin & Win Popup settings & wheel odds saved to Supabase!');
    } catch (err: any) {
      showToast(err.message || 'Failed saving Spin Wheel configuration', 'error');
    } finally {
      setSavingSpin(false);
    }
  };

  const handleAddSegment = () => {
    const newSeg: SpinSegmentAdmin = {
      id: `new-${Date.now()}`,
      sort_order: segments.length + 1,
      label: 'Rs 200 OFF',
      win_title: 'Rs 200 Discount',
      win_description: 'Congrats! Enjoy Rs 200 OFF on orders of Rs 2,500+.',
      icon_type: 'ticket',
      reward_type: 'fixed_amount',
      discount_value: 200,
      min_spend: 2500,
      probability_weight: 10,
      is_zero_chance: false,
      is_jackpot: false,
      slice_color: null,
      text_color: null,
      is_active: true,
    };
    setSegments([...segments, newSeg]);
  };

  const updateSegment = (index: number, patch: Partial<SpinSegmentAdmin>) => {
    setSegments((prev) => prev.map((s, i) => (i === index ? { ...s, ...patch } : s)));
  };

  const moveSegment = (index: number, dir: 'up' | 'down') => {
    const target = dir === 'up' ? index - 1 : index + 1;
    if (target < 0 || target >= segments.length) return;
    const copy = [...segments];
    [copy[index], copy[target]] = [copy[target], copy[index]];
    setSegments(copy.map((s, idx) => ({ ...s, sort_order: idx + 1 })));
  };

  const removeSegment = (index: number) => {
    setSegments((prev) => prev.filter((_, i) => i !== index));
  };

  const handleDeleteLead = async (id: string) => {
    setDeletingLeadId(id);
    try {
      const res = await fetch(`/api/admin/spin-wheel?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { 'x-admin-session': 'authenticated' },
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.message);
      setSpinEntries((prev) => prev.filter((e) => e.id !== id));
      showToast('Spin lead deleted.');
    } catch (err: any) {
      showToast(err.message || 'Delete failed', 'error');
    } finally {
      setDeletingLeadId(null);
    }
  };

  const handleClearAllLeads = async () => {
    try {
      const res = await fetch('/api/admin/spin-wheel?all=true', {
        method: 'DELETE',
        headers: { 'x-admin-session': 'authenticated' },
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.message);
      setSpinEntries([]);
      setConfirmClearLeads(false);
      showToast('All Spin & Win leads cleared.');
    } catch (err: any) {
      showToast(err.message || 'Clear failed', 'error');
    }
  };

  const exportLeadsCsv = () => {
    const header = ['Date', 'Name', 'Email', 'Phone', 'Prize Won', 'Reward Type', 'Coupon Code', 'Timestamp'];
    const rows = spinEntries.map((e) => [
      e.spin_date,
      `"${(e.customer_name || '').replace(/"/g, '""')}"`,
      e.email,
      `"${e.phone}"`,
      `"${(e.prize_label || '').replace(/"/g, '""')}"`,
      e.reward_type,
      e.coupon_code || '',
      e.created_at,
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `spin-wheel-leads-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const totalProbability = useMemo(() => {
    return segments
      .filter((s) => s.is_active && !s.is_zero_chance)
      .reduce((acc, s) => acc + Number(s.probability_weight || 0), 0);
  }, [segments]);

  const filteredLeads = useMemo(() => {
    const q = leadSearch.trim().toLowerCase();
    if (!q) return spinEntries;
    return spinEntries.filter(
      (e) =>
        e.customer_name.toLowerCase().includes(q) ||
        e.email.toLowerCase().includes(q) ||
        e.phone.includes(q) ||
        (e.coupon_code || '').toLowerCase().includes(q) ||
        e.prize_label.toLowerCase().includes(q)
    );
  }, [spinEntries, leadSearch]);

  const filteredSubscribers = subscribers.filter(
    (s) =>
      s.email.toLowerCase().includes(subscriberSearch.toLowerCase()) ||
      (s.whatsapp_number && s.whatsapp_number.includes(subscriberSearch))
  );

  const saveWelcomeSyncingMode = async (e: React.FormEvent) => {
    // Keep existing WelcomePopup save intact while preserving activePopupType
    await handleSavePopupSettings(e);
    await supabase
      .from('popup_settings')
      .update({ active_popup_type: activeMode, is_enabled: activeMode === 'welcome' })
      .eq('id', 'default');
  };

  return (
    <div className="space-y-6">
      {/* 1. MUTUAL EXCLUSIVE POPUP MODE SELECTOR (Welcome vs Spin Wheel vs Off) */}
      <div className="bg-white p-5 md:p-6 rounded-3xl border border-gray-200 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-gray-100 pb-3">
          <div>
            <h2 className="text-base md:text-lg font-serif font-extrabold text-gray-900 flex items-center gap-2">
              <Power className="w-5 h-5 text-[#a63b7e]" /> Storefront Popup Switcher (Only 1 Active at a Time)
            </h2>
            <p className="text-[11px] text-gray-500">
              Enable either the <strong>New Spin &amp; Win Wheel Popup</strong> or keep the <strong>Previous Welcome Offer Popup</strong> active.
            </p>
          </div>
          {switchingMode && (
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#a63b7e]">
              <Loader2 className="w-4 h-4 animate-spin" /> Switching live popup...
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          {/* Card 1: New Spin & Win Popup */}
          <div
            className={`p-4 rounded-2xl border-2 transition flex flex-col justify-between gap-3 ${
              activeMode === 'spin'
                ? 'border-[#a63b7e] bg-pink-50/50 ring-2 ring-pink-200'
                : 'border-gray-200 bg-gray-50/40'
            }`}
          >
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-extrabold text-sm text-gray-900 flex items-center gap-1.5">
                  🎡 Spin &amp; Win Wheel
                </span>
                {activeMode === 'spin' ? (
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-extrabold">
                    LIVE NOW
                  </span>
                ) : (
                  <span className="px-2.5 py-0.5 rounded-full bg-gray-200 text-gray-600 text-[10px] font-bold">
                    Inactive
                  </span>
                )}
              </div>
              <p className="text-[11px] text-gray-500 leading-relaxed">
                1 free daily spin with genuine Name + Email + PK Phone validation &amp; weighted prize odds.
              </p>
            </div>

            <button
              type="button"
              disabled={switchingMode || activeMode === 'spin'}
              onClick={() => handleSelectMode('spin')}
              className={`w-full py-2.5 rounded-xl font-extrabold text-xs transition ${
                activeMode === 'spin'
                  ? 'bg-[#a63b7e] text-white cursor-default'
                  : 'bg-white border border-[#a63b7e] text-[#a63b7e] hover:bg-[#a63b7e] hover:text-white'
              }`}
            >
              {activeMode === 'spin' ? '✓ Spin Wheel Enabled' : 'Enable Spin Wheel Popup'}
            </button>
          </div>

          {/* Card 2: Previous Welcome Offer Popup */}
          <div
            className={`p-4 rounded-2xl border-2 transition flex flex-col justify-between gap-3 ${
              activeMode === 'welcome'
                ? 'border-[#a63b7e] bg-pink-50/50 ring-2 ring-pink-200'
                : 'border-gray-200 bg-gray-50/40'
            }`}
          >
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-extrabold text-sm text-gray-900 flex items-center gap-1.5">
                  ✨ Previous Welcome Popup
                </span>
                {activeMode === 'welcome' ? (
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-extrabold">
                    LIVE NOW
                  </span>
                ) : (
                  <span className="px-2.5 py-0.5 rounded-full bg-gray-200 text-gray-600 text-[10px] font-bold">
                    Inactive
                  </span>
                )}
              </div>
              <p className="text-[11px] text-gray-500 leading-relaxed">
                Your classic newsletter &amp; public coupon unlock popup (preserved with all settings).
              </p>
            </div>

            <button
              type="button"
              disabled={switchingMode || activeMode === 'welcome'}
              onClick={() => handleSelectMode('welcome')}
              className={`w-full py-2.5 rounded-xl font-extrabold text-xs transition ${
                activeMode === 'welcome'
                  ? 'bg-[#a63b7e] text-white cursor-default'
                  : 'bg-white border border-gray-300 text-gray-800 hover:bg-gray-900 hover:text-white'
              }`}
            >
              {activeMode === 'welcome' ? '✓ Welcome Popup Enabled' : 'Enable Welcome Popup'}
            </button>
          </div>

          {/* Card 3: Disable All Popups */}
          <div
            className={`p-4 rounded-2xl border-2 transition flex flex-col justify-between gap-3 ${
              activeMode === 'none'
                ? 'border-gray-800 bg-gray-100 ring-2 ring-gray-300'
                : 'border-gray-200 bg-gray-50/40'
            }`}
          >
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-extrabold text-sm text-gray-900 flex items-center gap-1.5">
                  ⛔ Popups Turned Off
                </span>
                {activeMode === 'none' && (
                  <span className="px-2.5 py-0.5 rounded-full bg-gray-800 text-white text-[10px] font-extrabold">
                    DISABLED
                  </span>
                )}
              </div>
              <p className="text-[11px] text-gray-500 leading-relaxed">
                Temporarily hide both Welcome and Spin Wheel popups from storefront visitors.
              </p>
            </div>

            <button
              type="button"
              disabled={switchingMode || activeMode === 'none'}
              onClick={() => handleSelectMode('none')}
              className={`w-full py-2.5 rounded-xl font-extrabold text-xs transition ${
                activeMode === 'none'
                  ? 'bg-gray-900 text-white cursor-default'
                  : 'bg-white border border-gray-300 text-gray-700 hover:bg-red-50 hover:text-red-700 hover:border-red-300'
              }`}
            >
              {activeMode === 'none' ? '✓ Popups Disabled' : 'Disable All Popups'}
            </button>
          </div>
        </div>
      </div>

      {/* Sub-Navigation Pills */}
      <div className="flex flex-wrap gap-2 text-xs font-extrabold">
        <button
          type="button"
          onClick={() => setSubTab('spin')}
          className={`px-4 py-2.5 rounded-2xl transition flex items-center gap-2 border ${
            subTab === 'spin'
              ? 'bg-[#a63b7e] text-white border-[#a63b7e] shadow-md'
              : 'bg-white text-gray-700 border-gray-200 hover:bg-pink-50'
          }`}
        >
          <Gift className="w-4 h-4" /> Spin &amp; Win Customizer &amp; Odds ({segments.length} Slices)
        </button>

        <button
          type="button"
          onClick={() => setSubTab('leads')}
          className={`px-4 py-2.5 rounded-2xl transition flex items-center gap-2 border ${
            subTab === 'leads'
              ? 'bg-[#a63b7e] text-white border-[#a63b7e] shadow-md'
              : 'bg-white text-gray-700 border-gray-200 hover:bg-pink-50'
          }`}
        >
          <Trophy className="w-4 h-4" /> Spin Leads &amp; Subscribers ({spinEntries.length} / {subscribers.length})
        </button>

        <button
          type="button"
          onClick={() => setSubTab('welcome')}
          className={`px-4 py-2.5 rounded-2xl transition flex items-center gap-2 border ${
            subTab === 'welcome'
              ? 'bg-[#a63b7e] text-white border-[#a63b7e] shadow-md'
              : 'bg-white text-gray-700 border-gray-200 hover:bg-pink-50'
          }`}
        >
          <Sparkles className="w-4 h-4" /> Previous Welcome Popup Settings
        </button>
      </div>

      {/* ===================== SUB-TAB 1: SPIN & WIN CUSTOMIZER ===================== */}
      {subTab === 'spin' && (
        loadingSpin ? (
          <div className="py-16 text-center text-xs text-gray-500 flex items-center justify-center gap-2">
            <Loader2 className="w-5 h-5 animate-spin text-[#a63b7e]" /> Loading Spin &amp; Win database configuration...
          </div>
        ) : (
          <form onSubmit={handleSaveSpinConfig} className="space-y-6 text-xs">
            {/* Global Spin Settings + Theme Colors */}
            <div className="bg-white p-6 rounded-3xl border border-gray-200 shadow-xs space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-100 pb-3">
                <div>
                  <h3 className="text-base font-serif font-extrabold text-gray-900">
                    🎡 Spin &amp; Win Text, Timing &amp; Brand Colors
                  </h3>
                  <p className="text-[11px] text-gray-500">
                    All settings save directly to Supabase. Probabilities remain strictly hidden from storefront visitors.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={resettingCookie}
                    onClick={handleResetTestCookie}
                    className="bg-pink-50 hover:bg-pink-100 text-[#a63b7e] border border-pink-200 px-3.5 py-2.5 rounded-2xl font-extrabold text-xs transition flex items-center gap-1.5"
                    title="Clear daily seen cookie in this browser to preview live popup immediately"
                  >
                    {resettingCookie ? 'Clearing...' : 'Reset Test Cookie'}
                  </button>

                  <button
                    type="submit"
                    disabled={savingSpin}
                    className="bg-[#a63b7e] hover:bg-[#872b64] text-white px-5 py-2.5 rounded-2xl font-extrabold text-xs shadow-md transition flex items-center gap-2"
                  >
                    <Save className="w-4 h-4" /> {savingSpin ? 'Saving...' : 'Save Spin Wheel Settings'}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div>
                  <label className="font-extrabold text-gray-700 block mb-1">Marquee Badge Text</label>
                  <input
                    type="text"
                    value={spinSettings.badge_text}
                    onChange={(e) => setSpinSettings({ ...spinSettings, badge_text: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-xl font-bold focus:outline-none focus:ring-2 focus:ring-[#a63b7e]"
                  />
                </div>

                <div>
                  <label className="font-extrabold text-gray-700 block mb-1">Delay Before Popup (Seconds)</label>
                  <input
                    type="number"
                    min={0}
                    max={60}
                    value={spinSettings.delay_seconds}
                    onChange={(e) => setSpinSettings({ ...spinSettings, delay_seconds: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-xl font-bold focus:outline-none focus:ring-2 focus:ring-[#a63b7e]"
                  />
                </div>

                <div>
                  <label className="font-extrabold text-gray-700 block mb-1">Prize Code Prefix</label>
                  <input
                    type="text"
                    maxLength={6}
                    value={spinSettings.coupon_prefix}
                    onChange={(e) =>
                      setSpinSettings({ ...spinSettings, coupon_prefix: e.target.value.toUpperCase() })
                    }
                    className="w-full px-3 py-2 border border-gray-300 rounded-xl font-mono font-extrabold uppercase focus:outline-none focus:ring-2 focus:ring-[#a63b7e]"
                  />
                </div>

                <div>
                  <label className="font-extrabold text-gray-700 block mb-1">Coupon Expiry (Hours)</label>
                  <input
                    type="number"
                    min={1}
                    max={720}
                    value={spinSettings.expiry_hours}
                    onChange={(e) => setSpinSettings({ ...spinSettings, expiry_hours: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-xl font-bold focus:outline-none focus:ring-2 focus:ring-[#a63b7e]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="font-extrabold text-gray-700 block mb-1">Main Headline</label>
                  <input
                    type="text"
                    value={spinSettings.headline}
                    onChange={(e) => setSpinSettings({ ...spinSettings, headline: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-xl font-bold focus:outline-none focus:ring-2 focus:ring-[#a63b7e]"
                  />
                </div>

                <div>
                  <label className="font-extrabold text-gray-700 block mb-1">Subheadline / Instruction</label>
                  <input
                    type="text"
                    value={spinSettings.subheadline}
                    onChange={(e) => setSpinSettings({ ...spinSettings, subheadline: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#a63b7e]"
                  />
                </div>

                <div>
                  <label className="font-extrabold text-gray-700 block mb-1">Spin Button Text</label>
                  <input
                    type="text"
                    value={spinSettings.button_text}
                    onChange={(e) => setSpinSettings({ ...spinSettings, button_text: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-xl font-bold focus:outline-none focus:ring-2 focus:ring-[#a63b7e]"
                  />
                </div>

                <div>
                  <label className="font-extrabold text-gray-700 block mb-1">Footer Note / Security Max IP Spins/Day</label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={spinSettings.footer_note}
                      onChange={(e) => setSpinSettings({ ...spinSettings, footer_note: e.target.value })}
                      className="flex-1 px-3 py-2 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#a63b7e]"
                    />
                    <input
                      type="number"
                      min={1}
                      max={50}
                      title="Max spins per IP per day"
                      value={spinSettings.max_spins_per_ip_per_day}
                      onChange={(e) =>
                        setSpinSettings({ ...spinSettings, max_spins_per_ip_per_day: Number(e.target.value) })
                      }
                      className="w-20 px-2.5 py-2 border border-gray-300 rounded-xl font-bold text-center"
                    />
                  </div>
                </div>
              </div>

              {/* Wheel Hub, Branding & Form Input Placeholders */}
              <div className="p-4 bg-gray-50/70 border border-gray-200 rounded-2xl space-y-3">
                <p className="font-extrabold text-gray-800 text-xs">
                  Branding, Wheel Center Hub &amp; Lead Input Placeholders
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div>
                    <label className="font-bold text-gray-700 block mb-1">Top Brand Label</label>
                    <input
                      type="text"
                      value={spinSettings.brand_label || ''}
                      onChange={(e) => setSpinSettings({ ...spinSettings, brand_label: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-xl bg-white font-bold"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-gray-700 block mb-1">Center Hub Button Text</label>
                    <input
                      type="text"
                      maxLength={10}
                      value={spinSettings.hub_text || 'SPIN'}
                      onChange={(e) => setSpinSettings({ ...spinSettings, hub_text: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-xl bg-white font-extrabold uppercase"
                    />
                  </div>
                  <div className="flex items-end pb-1">
                    <label className="flex items-center gap-2 px-3 py-2 rounded-xl border border-gray-300 bg-white cursor-pointer font-bold w-full">
                      <input
                        type="checkbox"
                        checked={spinSettings.show_brand_logo !== false}
                        onChange={(e) => setSpinSettings({ ...spinSettings, show_brand_logo: e.target.checked })}
                        className="w-4 h-4 text-[#a63b7e] rounded"
                      />
                      <span>Show Brand Logo Icon</span>
                    </label>
                  </div>
                  <div>
                    <label className="font-bold text-gray-700 block mb-1">Name Placeholder</label>
                    <input
                      type="text"
                      value={spinSettings.name_placeholder || ''}
                      onChange={(e) => setSpinSettings({ ...spinSettings, name_placeholder: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-xl bg-white"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="font-bold text-gray-700 block mb-1">Email Input Placeholder</label>
                    <input
                      type="text"
                      value={spinSettings.email_placeholder || ''}
                      onChange={(e) => setSpinSettings({ ...spinSettings, email_placeholder: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-xl bg-white"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="font-bold text-gray-700 block mb-1">Phone Input Placeholder</label>
                    <input
                      type="text"
                      value={spinSettings.phone_placeholder || ''}
                      onChange={(e) => setSpinSettings({ ...spinSettings, phone_placeholder: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-xl bg-white"
                    />
                  </div>
                </div>
              </div>

              {/* Congratulations / Win Card Text Customization */}
              <div className="p-4 bg-amber-50/50 border border-amber-200/80 rounded-2xl space-y-3">
                <p className="font-extrabold text-amber-950 text-xs">
                  Prize Win Card / Congratulations Screen Text
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  <div>
                    <label className="font-bold text-gray-700 block mb-1">Congrats Heading</label>
                    <input
                      type="text"
                      value={spinSettings.congrats_title || ''}
                      onChange={(e) => setSpinSettings({ ...spinSettings, congrats_title: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-xl bg-white font-bold"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-gray-700 block mb-1">Congrats Subtitle</label>
                    <input
                      type="text"
                      value={spinSettings.congrats_subtitle || ''}
                      onChange={(e) => setSpinSettings({ ...spinSettings, congrats_subtitle: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-xl bg-white"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-gray-700 block mb-1">Redeem CTA Button Text</label>
                    <input
                      type="text"
                      value={spinSettings.redeem_button_text || ''}
                      onChange={(e) => setSpinSettings({ ...spinSettings, redeem_button_text: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-xl bg-white font-bold"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="font-bold text-gray-700 block mb-1">Daily Spin Used Note</label>
                    <input
                      type="text"
                      value={spinSettings.daily_limit_note || ''}
                      onChange={(e) => setSpinSettings({ ...spinSettings, daily_limit_note: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-xl bg-white"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-gray-700 block mb-1">Dismiss Link Text</label>
                    <input
                      type="text"
                      value={spinSettings.later_button_text || ''}
                      onChange={(e) => setSpinSettings({ ...spinSettings, later_button_text: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-xl bg-white"
                    />
                  </div>
                </div>
              </div>

              {/* Brand Colors & Presets */}
              <div className="p-4 bg-pink-50/50 border border-pink-100 rounded-2xl flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-4">
                  <span className="font-extrabold text-gray-800 flex items-center gap-1.5">
                    <Palette className="w-4 h-4 text-[#a63b7e]" /> Wheel Brand Colors:
                  </span>
                  <label className="flex items-center gap-2 font-bold">
                    <input
                      type="color"
                      value={spinSettings.primary_color}
                      onChange={(e) => setSpinSettings({ ...spinSettings, primary_color: e.target.value })}
                      className="w-8 h-8 rounded-lg border border-gray-300 cursor-pointer"
                    />
                    <span>Primary</span>
                  </label>
                  <label className="flex items-center gap-2 font-bold">
                    <input
                      type="color"
                      value={spinSettings.secondary_color}
                      onChange={(e) => setSpinSettings({ ...spinSettings, secondary_color: e.target.value })}
                      className="w-8 h-8 rounded-lg border border-gray-300 cursor-pointer"
                    />
                    <span>Deep Plum</span>
                  </label>
                  <label className="flex items-center gap-2 font-bold">
                    <input
                      type="color"
                      value={spinSettings.accent_gold_color}
                      onChange={(e) => setSpinSettings({ ...spinSettings, accent_gold_color: e.target.value })}
                      className="w-8 h-8 rounded-lg border border-gray-300 cursor-pointer"
                    />
                    <span>Gold Accent</span>
                  </label>
                  <label className="flex items-center gap-2 font-bold">
                    <input
                      type="color"
                      value={spinSettings.slice_light_color || '#fff5f8'}
                      onChange={(e) => setSpinSettings({ ...spinSettings, slice_light_color: e.target.value })}
                      className="w-8 h-8 rounded-lg border border-gray-300 cursor-pointer"
                    />
                    <span>Light Slice</span>
                  </label>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setSpinSettings({
                        ...spinSettings,
                        primary_color: '#a63b7e',
                        secondary_color: '#4a1236',
                        accent_gold_color: '#f59e0b',
                        slice_light_color: '#fff5f8',
                      })
                    }
                    className="px-3 py-1.5 rounded-xl bg-white border border-pink-200 font-bold text-[11px] hover:bg-pink-100 transition"
                  >
                    Imani&apos;s Brand Plum
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setSpinSettings({
                        ...spinSettings,
                        primary_color: '#b91c46',
                        secondary_color: '#4c0519',
                        accent_gold_color: '#f59e0b',
                        slice_light_color: '#fff5f8',
                      })
                    }
                    className="px-3 py-1.5 rounded-xl bg-white border border-red-200 font-bold text-[11px] hover:bg-red-50 transition"
                  >
                    Royal Crimson &amp; Gold
                  </button>
                </div>
              </div>
            </div>

            {/* Wheel Segments & Probability Weight Editor */}
            <div className="bg-white p-6 rounded-3xl border border-gray-200 shadow-xs space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-100 pb-3">
                <div>
                  <h3 className="text-base font-serif font-extrabold text-gray-900">
                    🎯 Wheel Prizes &amp; Winning Probabilities
                  </h3>
                  <p className="text-[11px] text-gray-500">
                    Tick <strong>&ldquo;0% Chance (Never Win)&rdquo;</strong> to show a prize on the wheel visually while ensuring users can <strong>never</strong> land on it. Set e.g. <strong>5%</strong> for lucky rewards.
                  </p>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <span
                    className={`px-3 py-1.5 rounded-full text-[11px] font-extrabold ${
                      totalProbability === 100
                        ? 'bg-emerald-100 text-emerald-800'
                        : totalProbability > 0
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-red-100 text-red-700'
                    }`}
                  >
                    Total Active Weight: {totalProbability}%
                  </span>

                  <button
                    type="button"
                    onClick={handleAddSegment}
                    className="px-4 py-2 rounded-xl bg-gray-900 hover:bg-black text-white font-extrabold text-xs flex items-center gap-1.5"
                  >
                    <Plus className="w-4 h-4" /> Add Slice
                  </button>
                </div>
              </div>

              <div className="space-y-3">
                {segments.map((seg, idx) => (
                  <div
                    key={seg.id}
                    className={`p-4 rounded-2xl border transition space-y-3 ${
                      !seg.is_active
                        ? 'bg-gray-50 border-gray-200 opacity-65'
                        : seg.is_zero_chance
                        ? 'bg-red-50/40 border-red-200'
                        : 'bg-white border-gray-200'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 pb-2.5">
                      <div className="flex items-center gap-2">
                        <span className="w-6 h-6 rounded-full bg-[#a63b7e] text-white font-extrabold text-[11px] flex items-center justify-center">
                          {idx + 1}
                        </span>
                        <span className="font-extrabold text-sm text-gray-900">{seg.label}</span>

                        {seg.is_zero_chance ? (
                          <span className="px-2.5 py-0.5 rounded-full bg-red-100 text-red-700 text-[10px] font-extrabold flex items-center gap-1">
                            <Ban className="w-3 h-3" /> 0% — NEVER WINS
                          </span>
                        ) : (
                          <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-extrabold">
                            {totalProbability > 0
                              ? `${((Number(seg.probability_weight || 0) / totalProbability) * 100).toFixed(1)}% real odds`
                              : `${seg.probability_weight}% weight`}
                          </span>
                        )}

                        {seg.is_jackpot && (
                          <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-extrabold">
                            ★ Jackpot
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => moveSegment(idx, 'up')}
                          disabled={idx === 0}
                          className="p-1.5 rounded-lg bg-gray-100 hover:bg-gray-200 disabled:opacity-30"
                          title="Move Up"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveSegment(idx, 'down')}
                          disabled={idx === segments.length - 1}
                          className="p-1.5 rounded-lg bg-gray-100 hover:bg-gray-200 disabled:opacity-30"
                          title="Move Down"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <label className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-gray-100 cursor-pointer font-bold">
                          <input
                            type="checkbox"
                            checked={seg.is_active}
                            onChange={(e) => updateSegment(idx, { is_active: e.target.checked })}
                            className="text-[#a63b7e]"
                          />
                          <span>Visible</span>
                        </label>
                        <button
                          type="button"
                          onClick={() => removeSegment(idx)}
                          className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg"
                          title="Delete Slice"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      <div>
                        <label className="font-bold text-gray-600 block mb-1">Wheel Slice Label *</label>
                        <input
                          type="text"
                          required
                          value={seg.label}
                          onChange={(e) => updateSegment(idx, { label: e.target.value })}
                          className="w-full px-3 py-2 border border-gray-300 rounded-xl font-bold"
                        />
                      </div>

                      <div>
                        <label className="font-bold text-gray-600 block mb-1">Reward Type</label>
                        <select
                          value={seg.reward_type}
                          onChange={(e) =>
                            updateSegment(idx, {
                              reward_type: e.target.value as SpinSegmentAdmin['reward_type'],
                            })
                          }
                          className="w-full px-3 py-2 border border-gray-300 rounded-xl bg-white font-bold"
                        >
                          <option value="fixed_amount">Fixed Amount OFF (Rs.)</option>
                          <option value="percentage">Percentage OFF (%)</option>
                          <option value="free_shipping">100% Free Delivery</option>
                          <option value="flat_shipping">Flat Delivery Fee (Rs.)</option>
                          <option value="free_gift">Free Item / Mystery Gift</option>
                        </select>
                      </div>

                      <div>
                        <label className="font-bold text-gray-600 block mb-1">
                          {seg.reward_type === 'percentage'
                            ? 'Discount (%)'
                            : seg.reward_type === 'flat_shipping'
                            ? 'Flat Delivery (Rs.)'
                            : 'Discount Value (Rs.)'}
                        </label>
                        <input
                          type="number"
                          min={0}
                          disabled={seg.reward_type === 'free_shipping' || seg.reward_type === 'free_gift'}
                          value={seg.discount_value}
                          onChange={(e) => updateSegment(idx, { discount_value: Number(e.target.value) || 0 })}
                          className="w-full px-3 py-2 border border-gray-300 rounded-xl font-bold disabled:bg-gray-100"
                        />
                      </div>

                      <div>
                        <label className="font-bold text-gray-600 block mb-1">Min. Order Spend (Rs.)</label>
                        <input
                          type="number"
                          min={0}
                          value={seg.min_spend}
                          onChange={(e) => updateSegment(idx, { min_spend: Number(e.target.value) || 0 })}
                          className="w-full px-3 py-2 border border-gray-300 rounded-xl font-bold"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
                      <div>
                        <label className="font-bold text-gray-600 block mb-1">Win Card Headline</label>
                        <input
                          type="text"
                          value={seg.win_title}
                          onChange={(e) => updateSegment(idx, { win_title: e.target.value })}
                          className="w-full px-3 py-2 border border-gray-300 rounded-xl font-bold"
                        />
                      </div>

                      <div className="lg:col-span-2">
                        <label className="font-bold text-gray-600 block mb-1">Win Description Text</label>
                        <input
                          type="text"
                          value={seg.win_description}
                          onChange={(e) => updateSegment(idx, { win_description: e.target.value })}
                          className="w-full px-3 py-2 border border-gray-300 rounded-xl"
                        />
                      </div>

                      <div>
                        <label className="font-bold text-gray-600 block mb-1">Slice Icon</label>
                        <select
                          value={seg.icon_type}
                          onChange={(e) => updateSegment(idx, { icon_type: e.target.value })}
                          className="w-full px-3 py-2 border border-gray-300 rounded-xl bg-white font-bold"
                        >
                          <option value="ticket">🎟️ Coupon Ticket</option>
                          <option value="truck">🚚 Delivery Truck</option>
                          <option value="gift">🎁 Mystery Gift</option>
                          <option value="shirt">👕 Clothing / Apparel</option>
                          <option value="percent">🏷️ Percent Tag</option>
                          <option value="sparkles">✨ Sparkles / Jackpot</option>
                        </select>
                      </div>
                    </div>

                    {/* Probability & Zero-Chance Controls */}
                    <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-gray-100">
                      <div className="flex items-center gap-2">
                        <label className="font-extrabold text-gray-800">Lucky Chance %:</label>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          step="1"
                          disabled={seg.is_zero_chance}
                          value={seg.is_zero_chance ? 0 : seg.probability_weight}
                          onChange={(e) =>
                            updateSegment(idx, { probability_weight: Math.max(0, Number(e.target.value) || 0) })
                          }
                          className="w-20 px-3 py-1.5 border border-gray-300 rounded-xl font-extrabold text-center disabled:bg-gray-100"
                        />
                      </div>

                      <label className="flex items-center gap-2 px-3 py-1.5 rounded-xl border border-red-200 bg-red-50 cursor-pointer font-extrabold text-red-800">
                        <input
                          type="checkbox"
                          checked={seg.is_zero_chance}
                          onChange={(e) =>
                            updateSegment(idx, {
                              is_zero_chance: e.target.checked,
                              probability_weight: e.target.checked ? 0 : seg.probability_weight || 5,
                            })
                          }
                          className="w-4 h-4 text-red-600 rounded"
                        />
                        <span>Tick 0% Chance (Never Win on Spin)</span>
                      </label>

                      <label className="flex items-center gap-2 px-3 py-1.5 rounded-xl border border-amber-200 bg-amber-50 cursor-pointer font-bold text-amber-900">
                        <input
                          type="checkbox"
                          checked={seg.is_jackpot}
                          onChange={(e) => updateSegment(idx, { is_jackpot: e.target.checked })}
                          className="w-4 h-4 text-amber-600 rounded"
                        />
                        <span>Mark as Jackpot</span>
                      </label>

                      <div className="flex items-center gap-2 px-3 py-1 rounded-xl border border-gray-200 bg-gray-50">
                        <span className="font-bold text-gray-600">Slice BG:</span>
                        <input
                          type="color"
                          value={
                            seg.slice_color ||
                            (idx % 2 === 0 ? spinSettings.primary_color : spinSettings.slice_light_color || '#fff5f8')
                          }
                          onChange={(e) => updateSegment(idx, { slice_color: e.target.value })}
                          className="w-6 h-6 rounded border border-gray-300 cursor-pointer"
                        />
                        <span className="font-bold text-gray-600 ml-1">Text:</span>
                        <input
                          type="color"
                          value={seg.text_color || (idx % 2 === 0 ? '#ffffff' : spinSettings.secondary_color)}
                          onChange={(e) => updateSegment(idx, { text_color: e.target.value })}
                          className="w-6 h-6 rounded border border-gray-300 cursor-pointer"
                        />
                        {(seg.slice_color || seg.text_color) && (
                          <button
                            type="button"
                            onClick={() => updateSegment(idx, { slice_color: null, text_color: null })}
                            className="text-[10px] font-bold text-gray-500 hover:text-gray-900 underline ml-1"
                          >
                            Auto
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  type="submit"
                  disabled={savingSpin}
                  className="bg-[#a63b7e] hover:bg-[#872b64] text-white px-7 py-3 rounded-2xl font-extrabold text-xs shadow-lg transition flex items-center gap-2"
                >
                  <Save className="w-4 h-4" /> {savingSpin ? 'Saving All Changes...' : 'Save Spin Wheel & Probabilities Live'}
                </button>
              </div>
            </div>
          </form>
        )
      )}

      {/* ===================== SUB-TAB 2: CAPTURED SPIN LEADS + SUBSCRIBERS ===================== */}
      {subTab === 'leads' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 text-xs">
          {/* Spin Wheel Leads (7 cols) */}
          <div className="lg:col-span-7 bg-white p-6 rounded-3xl border border-gray-200 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-100 pb-3">
              <div>
                <h3 className="text-base font-serif font-extrabold text-gray-900 flex items-center gap-2">
                  <Trophy className="w-5 h-5 text-amber-500" /> Spin &amp; Win Customer Leads ({spinEntries.length})
                </h3>
                <p className="text-[11px] text-gray-500">Verified names, emails, mobile numbers &amp; prize coupons issued.</p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={exportLeadsCsv}
                  disabled={spinEntries.length === 0}
                  className="px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-extrabold text-[11px] flex items-center gap-1 disabled:opacity-40"
                >
                  <Download className="w-3.5 h-3.5" /> Export CSV
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClearLeads(true)}
                  disabled={spinEntries.length === 0}
                  className="px-3 py-1.5 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 font-extrabold text-[11px] flex items-center gap-1 disabled:opacity-40"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Clear All
                </button>
              </div>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-gray-400 absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Search by name, email, phone, or prize code..."
                value={leadSearch}
                onChange={(e) => setLeadSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-2 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#a63b7e]"
              />
            </div>

            <div className="max-h-[460px] overflow-y-auto border border-gray-100 rounded-2xl divide-y divide-gray-100">
              {filteredLeads.length > 0 ? (
                filteredLeads.map((entry) => (
                  <div key={entry.id} className="p-3.5 hover:bg-gray-50 flex items-center justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-extrabold text-gray-900">{entry.customer_name}</span>
                        <span className="px-2 py-0.5 rounded-full bg-pink-100 text-[#a63b7e] font-extrabold text-[10px]">
                          {entry.prize_label}
                        </span>
                        {entry.coupon_code && (
                          <span className="px-2 py-0.5 rounded-md bg-gray-900 text-amber-300 font-mono font-bold text-[10px]">
                            {entry.coupon_code}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-0.5 text-[11px] text-gray-600">
                        <span className="flex items-center gap-1">
                          <Mail className="w-3 h-3 text-[#a63b7e]" /> {entry.email}
                        </span>
                        <span className="flex items-center gap-1 font-mono font-bold">
                          <Phone className="w-3 h-3 text-emerald-600" /> {entry.phone}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[10px] text-gray-400 font-mono">{entry.spin_date}</span>
                      <button
                        type="button"
                        disabled={deletingLeadId === entry.id}
                        onClick={() => handleDeleteLead(entry.id)}
                        className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))
              ) : (
                <div className="p-10 text-center text-gray-400">No Spin &amp; Win leads recorded yet.</div>
              )}
            </div>
          </div>

          {/* Newsletter Subscribers (5 cols) */}
          <div className="lg:col-span-5 bg-white p-6 rounded-3xl border border-gray-200 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <div>
                <h3 className="text-base font-serif font-extrabold text-gray-900 flex items-center gap-2">
                  <Users className="w-5 h-5 text-[#a63b7e]" /> All Subscribers ({subscribers.length})
                </h3>
                <p className="text-[11px] text-gray-500">Welcome Popup &amp; Spin Wheel contacts.</p>
              </div>
              <button
                type="button"
                onClick={() => setShowDeleteAllModal(true)}
                disabled={subscribers.length === 0}
                className="px-3 py-1 bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 rounded-full text-[10px] font-extrabold flex items-center gap-1 disabled:opacity-40"
              >
                <Trash2 className="w-3.5 h-3.5" /> Delete All
              </button>
            </div>

            <input
              type="text"
              placeholder="Search subscriber..."
              value={subscriberSearch}
              onChange={(e) => setSubscriberSearch(e.target.value)}
              className="w-full px-3 py-2 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#a63b7e]"
            />

            <div className="max-h-[460px] overflow-y-auto border border-gray-100 rounded-2xl divide-y divide-gray-100">
              {filteredSubscribers.length > 0 ? (
                filteredSubscribers.map((sub) => (
                  <div key={sub.id} className="p-3 hover:bg-gray-50 flex items-center justify-between gap-2">
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-1.5 font-bold text-gray-900 truncate">
                        <Mail className="w-3.5 h-3.5 text-[#a63b7e] shrink-0" />
                        <span className="truncate">{sub.email}</span>
                      </div>
                      {sub.whatsapp_number && (
                        <div className="flex items-center gap-1 text-[11px] text-gray-500">
                          <Phone className="w-3 h-3 text-green-600" />
                          <span>{sub.whatsapp_number}</span>
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[9px] px-2 py-0.5 rounded-full bg-gray-100 text-gray-600 font-bold">
                        {sub.source || 'welcome'}
                      </span>
                      <button
                        type="button"
                        onClick={() => setDeleteConfirmSub(sub)}
                        className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))
              ) : (
                <div className="p-8 text-center text-gray-400">No subscribers found.</div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ===================== SUB-TAB 3: PREVIOUS WELCOME POPUP SETTINGS ===================== */}
      {subTab === 'welcome' && (
        <form
          onSubmit={saveWelcomeSyncingMode}
          className="bg-white p-6 md:p-8 rounded-3xl border border-gray-200 shadow-xs space-y-4 text-xs max-w-3xl"
        >
          <div className="flex items-center justify-between border-b border-gray-100 pb-3">
            <div>
              <h3 className="text-lg font-serif font-bold text-gray-900 flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-[#a63b7e]" /> Previous Welcome Popup Configuration
              </h3>
              <p className="text-gray-500 text-[11px]">
                Customize text, timing &amp; fields for the classic Welcome Offer popup.
              </p>
            </div>
            <span
              className={`px-3 py-1 rounded-full text-[10px] font-extrabold ${
                activeMode === 'welcome' ? 'bg-emerald-100 text-emerald-800' : 'bg-gray-100 text-gray-600'
              }`}
            >
              {activeMode === 'welcome' ? 'Currently Active' : 'Standby (Use Switcher Above to Enable)'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="font-extrabold text-gray-700 block mb-1">Delay Before Showing (Seconds)</label>
              <div className="relative">
                <Clock className="w-4 h-4 text-gray-400 absolute left-3 top-2.5" />
                <input
                  type="number"
                  min={0}
                  max={60}
                  value={popupSettings.delay_seconds}
                  onChange={(e) => setPopupSettings({ ...popupSettings, delay_seconds: Number(e.target.value) })}
                  className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#a63b7e] font-bold"
                />
              </div>
            </div>

            <div>
              <label className="font-extrabold text-gray-700 block mb-1">Frequency (Days between popups)</label>
              <input
                type="number"
                min={0}
                max={30}
                value={popupSettings.frequency_days}
                onChange={(e) => setPopupSettings({ ...popupSettings, frequency_days: Number(e.target.value) })}
                className="w-full px-3 py-2 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#a63b7e] font-bold"
              />
            </div>
          </div>

          <div>
            <label className="font-extrabold text-gray-700 block mb-1">Discount Badge Label</label>
            <input
              type="text"
              value={popupSettings.discount_badge_text}
              onChange={(e) => setPopupSettings({ ...popupSettings, discount_badge_text: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-xl font-bold"
            />
          </div>

          <div>
            <label className="font-extrabold text-gray-700 block mb-1">Main Headline</label>
            <input
              type="text"
              required
              value={popupSettings.headline}
              onChange={(e) => setPopupSettings({ ...popupSettings, headline: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-xl font-bold text-gray-900"
            />
          </div>

          <div>
            <label className="font-extrabold text-gray-700 block mb-1">Short Description</label>
            <textarea
              rows={2}
              value={popupSettings.description}
              onChange={(e) => setPopupSettings({ ...popupSettings, description: e.target.value })}
              className="w-full p-3 border border-gray-300 rounded-xl"
            />
          </div>

          <div>
            <label className="font-extrabold text-gray-700 block mb-1">Subscribe Button Text</label>
            <input
              type="text"
              value={popupSettings.button_text}
              onChange={(e) => setPopupSettings({ ...popupSettings, button_text: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-xl font-bold"
            />
          </div>

          <label className="flex items-center gap-2.5 p-3 border border-gray-200 rounded-2xl bg-pink-50/40 cursor-pointer">
            <input
              type="checkbox"
              checked={popupSettings.require_whatsapp}
              onChange={(e) => setPopupSettings({ ...popupSettings, require_whatsapp: e.target.checked })}
              className="w-4 h-4 text-[#a63b7e] rounded"
            />
            <div>
              <span className="font-extrabold text-gray-900 block text-xs">Require WhatsApp Number Field</span>
              <span className="text-[10px] text-gray-500">
                If enabled, visitor must provide both Email and WhatsApp number to unlock coupons.
              </span>
            </div>
          </label>

          <button
            type="submit"
            disabled={savingPopup}
            className="w-full py-3 bg-[#a63b7e] hover:bg-[#872b64] text-white rounded-2xl font-extrabold text-xs shadow-md transition flex items-center justify-center gap-2"
          >
            <Save className="w-4 h-4" /> {savingPopup ? 'Updating...' : 'Save Welcome Popup Settings'}
          </button>
        </form>
      )}

      {/* Confirm Clear Spin Leads Modal */}
      {confirmClearLeads && (
        <div className="fixed inset-0 z-[999] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-sm w-full space-y-4 shadow-2xl text-center text-xs">
            <ShieldAlert className="w-10 h-10 text-red-600 mx-auto" />
            <h4 className="font-serif font-bold text-lg text-gray-900">Clear All Spin Leads?</h4>
            <p className="text-gray-500">
              This will permanently remove all {spinEntries.length} Spin &amp; Win lead entries from the database.
            </p>
            <div className="flex gap-3 justify-center pt-2">
              <button
                type="button"
                onClick={() => setConfirmClearLeads(false)}
                className="px-4 py-2 rounded-xl border border-gray-300 font-bold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleClearAllLeads}
                className="px-5 py-2 rounded-xl bg-red-600 text-white font-extrabold"
              >
                Yes, Clear All
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
