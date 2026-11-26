'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import {
  X,
  User,
  Mail,
  Phone,
  Copy,
  Check,
  Clock,
  ShoppingBag,
  ChevronRight,
  Gift,
  AlertCircle,
  Loader2,
  Sparkles,
} from 'lucide-react';
import { validateSpinLeadInput } from '@/lib/spinWheel/validation';
import { useCartStore } from '@/lib/store/cart';
import { validateCouponCode } from '@/lib/coupons/couponService';

export interface PublicSpinSegment {
  id: string;
  sort_order: number;
  label: string;
  icon_type: string;
  reward_type: string;
  discount_value: number;
  min_spend: number;
  is_jackpot?: boolean;
  slice_color?: string | null;
  text_color?: string | null;
}

export interface PublicSpinSettings {
  delay_seconds: number;
  badge_text: string;
  headline: string;
  subheadline: string;
  button_text: string;
  footer_note: string;
  expiry_hours: number;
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

interface WonPrizeData {
  label: string;
  winTitle: string;
  winDescription: string;
  iconType: string;
  rewardType: string;
  discountValue: number;
  minSpend: number;
  couponCode: string;
  expiresAt: string;
  isJackpot?: boolean;
}

interface SpinWheelPopupProps {
  settings: PublicSpinSettings;
  segments: PublicSpinSegment[];
}

function getSliceGlyph(iconType: string, rewardType: string): string {
  switch (iconType) {
    case 'truck':
      return '🚚';
    case 'gift':
      return '🎁';
    case 'shirt':
      return '👕';
    case 'percent':
      return '🏷️';
    case 'sparkles':
      return '✨';
    case 'ticket':
    default:
      if (rewardType === 'free_shipping' || rewardType === 'flat_shipping') return '🚚';
      if (rewardType === 'free_gift') return '🎁';
      return '🎟️';
  }
}

function splitLabelLines(label: string): string[] {
  const clean = (label || '').trim();
  if (clean.length <= 10) return [clean];
  const words = clean.split(/\s+/);
  if (words.length >= 2) {
    const mid = Math.ceil(words.length / 2);
    return [words.slice(0, mid).join(' '), words.slice(mid).join(' ')];
  }
  return [clean.slice(0, 10), clean.slice(10, 20)];
}

export default function SpinWheelPopup({ settings, segments }: SpinWheelPopupProps) {
  const router = useRouter();
  const { getSubtotal, applyCoupon, setPendingSpinCoupon } = useCartStore();

  const [isOpen, setIsOpen] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSpinning, setIsSpinning] = useState(false);
  const [rotation, setRotation] = useState(0);
  const [wonPrize, setWonPrize] = useState<WonPrizeData | null>(null);
  const [copied, setCopied] = useState(false);
  const [countdown, setCountdown] = useState({ hrs: '23', min: '59', sec: '59' });

  const primary = settings.primary_color || '#a63b7e';
  const secondary = settings.secondary_color || '#4a1236';
  const gold = settings.accent_gold_color || '#f59e0b';

  // Open after configured delay and mark today's popup as seen on the server so refresh doesn't re-show it
  useEffect(() => {
    const delayMs = Math.max(0, Number(settings.delay_seconds ?? 2)) * 1000;
    const timer = setTimeout(() => {
      setIsOpen(true);
      fetch('/api/popup/seen', { method: 'POST' }).catch(() => {});
    }, delayMs);

    return () => clearTimeout(timer);
  }, [settings.delay_seconds]);

  // Live countdown timer on prize screen
  useEffect(() => {
    if (!wonPrize?.expiresAt) return;

    const updateTimer = () => {
      const diffMs = Math.max(0, new Date(wonPrize.expiresAt).getTime() - Date.now());
      const totalSeconds = Math.floor(diffMs / 1000);
      const h = Math.floor(totalSeconds / 3600);
      const m = Math.floor((totalSeconds % 3600) / 60);
      const s = totalSeconds % 60;
      setCountdown({
        hrs: String(h).padStart(2, '0'),
        min: String(m).padStart(2, '0'),
        sec: String(s).padStart(2, '0'),
      });
    };

    updateTimer();
    const interval = setInterval(updateTimer, 1000);
    return () => clearInterval(interval);
  }, [wonPrize]);

  const handleClose = () => {
    if (isSpinning) return; // Don't interrupt mid-spin
    setIsOpen(false);
    fetch('/api/popup/seen', { method: 'POST' }).catch(() => {});
  };

  const handleSpinSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (isSpinning || isSubmitting || wonPrize) return;

    setErrorMsg('');

    // Client-side immediate genuine data guard (matched identically by server API)
    const check = validateSpinLeadInput({ name, email, phone });
    if (!check.valid) {
      setErrorMsg(check.error || 'Please enter genuine details to spin.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch('/api/spin-wheel/spin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, phone }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        setErrorMsg(data.message || 'Could not complete your spin. Please check your details.');
        setIsSubmitting(false);
        return;
      }

      // Compute exact angle to land pointer (12 o'clock) cleanly on winning segment
      const total = segments.length;
      const sliceAngle = 360 / total;
      const idx =
        typeof data.segmentIndex === 'number' && data.segmentIndex >= 0
          ? data.segmentIndex
          : Math.max(0, segments.findIndex((s) => s.id === data.winningSegmentId));

      const centerAngle = (idx + 0.5) * sliceAngle;
      const jitter = (Math.random() - 0.5) * sliceAngle * 0.42;
      const targetMod = (360 - centerAngle + jitter + 360) % 360;
      const nextRotation = rotation - (rotation % 360) + 360 * 6 + targetMod;

      setIsSpinning(true);
      setIsSubmitting(false);
      setRotation(nextRotation);

      // Save pending coupon so user never loses it even if they close right after spin finishes
      if (data.prize?.couponCode) {
        setPendingSpinCoupon({
          code: data.prize.couponCode,
          label: data.prize.winTitle || data.prize.label,
          description: data.prize.winDescription,
          expiresAt: data.prize.expiresAt,
        });
      }

      // Reveal Congratulations modal smoothly after wheel finishes spinning
      setTimeout(() => {
        setIsSpinning(false);
        setWonPrize(data.prize);
      }, 4750);
    } catch {
      setErrorMsg('Network error while spinning. Please try again.');
      setIsSubmitting(false);
    }
  };

  const handleCopyCode = () => {
    if (!wonPrize?.couponCode) return;
    navigator.clipboard?.writeText(wonPrize.couponCode).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const handleRedeemAndShop = async () => {
    if (!wonPrize?.couponCode) return;
    navigator.clipboard?.writeText(wonPrize.couponCode).catch(() => {});

    setPendingSpinCoupon({
      code: wonPrize.couponCode,
      label: wonPrize.winTitle || wonPrize.label,
      description: wonPrize.winDescription,
      expiresAt: wonPrize.expiresAt,
    });

    const subtotal = getSubtotal();
    if (subtotal > 0) {
      const result = await validateCouponCode(wonPrize.couponCode, subtotal);
      if (result.success && result.code) {
        applyCoupon(result.code, result.discountAmount || 0, {
          shippingOverride: result.shippingFeeOverride ?? null,
          giftLabel: result.giftDescription ?? null,
        });
      }
    }

    setIsOpen(false);
    router.push('/shop');
  };

  // Precompute SVG wheel geometry
  const wheelSlices = useMemo(() => {
    const n = segments.length || 8;
    const cx = 200;
    const cy = 200;
    const r = 178;
    const sliceDeg = 360 / n;

    return segments.map((seg, i) => {
      const startDeg = i * sliceDeg - 90;
      const endDeg = (i + 1) * sliceDeg - 90;
      const midDeg = (startDeg + endDeg) / 2;

      const rad = (deg: number) => (deg * Math.PI) / 180;
      const x1 = cx + r * Math.cos(rad(startDeg));
      const y1 = cy + r * Math.sin(rad(startDeg));
      const x2 = cx + r * Math.cos(rad(endDeg));
      const y2 = cy + r * Math.sin(rad(endDeg));
      const largeArc = sliceDeg > 180 ? 1 : 0;

      const d = `M ${cx} ${cy} L ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${x2.toFixed(2)} ${y2.toFixed(2)} Z`;

      const isDarkSlice = i % 2 === 0;
      const lightSlice = settings.slice_light_color || '#fff5f8';
      const fill = seg.slice_color || (isDarkSlice ? primary : lightSlice);
      const textColor = seg.text_color || (isDarkSlice ? '#ffffff' : secondary);

      // Position text + icon radially inside wedge (upright facing outward from hub)
      const rotationAngle = midDeg + 90; // 0 deg at 12 o'clock
      const lines = splitLabelLines(seg.label);
      const glyph = getSliceGlyph(seg.icon_type, seg.reward_type);

      return {
        seg,
        d,
        fill,
        textColor,
        rotationAngle,
        lines,
        glyph,
        sliceDeg,
      };
    });
  }, [segments, primary, secondary, settings.slice_light_color]);

  const marqueeBulbs = useMemo(() => {
    return Array.from({ length: 16 }).map((_, idx) => {
      const angle = (idx * 360) / 16;
      const rad = (angle * Math.PI) / 180;
      const x = 200 + 189 * Math.cos(rad);
      const y = 200 + 189 * Math.sin(rad);
      return { idx, x, y };
    });
  }, []);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[99999] flex items-center justify-center p-3 sm:p-4 bg-black/70 backdrop-blur-sm animate-fadeIn">
      <div
        className="relative w-full max-w-[410px] rounded-[28px] shadow-2xl overflow-hidden flex flex-col max-h-[94vh] border-2"
        style={{
          borderColor: `${gold}66`,
          background: `radial-gradient(circle at 50% 25%, ${primary} 0%, ${secondary} 58%, #220618 100%)`,
        }}
      >
        {/* Subtle Radial Sunburst Rays Overlay */}
        <div
          className="absolute inset-0 opacity-15 pointer-events-none"
          style={{
            backgroundImage:
              'repeating-conic-gradient(from 0deg at 50% 35%, rgba(255,255,255,0.22) 0deg 12deg, transparent 12deg 24deg)',
          }}
        />

        {/* Close Button */}
        <button
          type="button"
          onClick={handleClose}
          disabled={isSpinning}
          aria-label="Close popup"
          className="absolute top-3 right-3 z-30 w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-white border border-white/25 flex items-center justify-center transition disabled:opacity-30"
        >
          <X className="w-4 h-4" />
        </button>

        {!wonPrize ? (
          /* ===================== SCREEN 1: SPIN WHEEL & VERIFIED FORM ===================== */
          <div className="relative z-10 overflow-y-auto px-4 pt-3.5 pb-4 space-y-2.5">
            {/* Top Brand & Marquee Badge */}
            <div className="text-center space-y-1">
              {(settings.show_brand_logo !== false || settings.brand_label) && (
                <div className="flex items-center justify-center gap-1.5">
                  {settings.show_brand_logo !== false && (
                    <div className="relative w-5 h-5 shrink-0 bg-white/95 rounded-full p-0.5 shadow-xs flex items-center justify-center">
                      <Image
                        src="/logo-icon-transparent.png"
                        alt={settings.brand_label || "Imani's Collection"}
                        width={16}
                        height={16}
                        className="object-contain"
                        unoptimized
                      />
                    </div>
                  )}
                  <span className="font-serif font-bold text-xs tracking-wide text-white/95">
                    {settings.brand_label && settings.brand_label !== "Imani's COLLECTION" ? (
                      settings.brand_label
                    ) : (
                      <>
                        Imani&apos;s <span className="text-amber-300">COLLECTION</span>
                      </>
                    )}
                  </span>
                </div>
              )}

              <div
                className="inline-block px-5 py-1 rounded-xl border-2 shadow-lg font-extrabold tracking-wider text-sm sm:text-base uppercase text-white"
                style={{
                  background: `linear-gradient(135deg, ${secondary} 0%, ${primary} 100%)`,
                  borderColor: gold,
                  boxShadow: `0 0 18px ${gold}66`,
                }}
              >
                <span className="text-amber-300 drop-shadow-xs">{settings.badge_text}</span>
              </div>

              <p className="text-[11px] text-pink-100/90 leading-snug max-w-xs mx-auto">
                {settings.subheadline || settings.headline}
              </p>
            </div>

            {/* Interactive SVG Spin Wheel + 3D Pedestal */}
            <div className="relative mx-auto w-[258px] sm:w-[280px] flex flex-col items-center select-none">
              {/* Top Pointer Pin */}
              <div className="relative z-20 -mb-4 drop-shadow-[0_4px_6px_rgba(0,0,0,0.5)]">
                <svg width="34" height="32" viewBox="0 0 34 32">
                  <polygon
                    points="17,31 3,3 31,3"
                    fill={gold}
                    stroke="#ffffff"
                    strokeWidth="2.5"
                    strokeLinejoin="round"
                  />
                  <polygon points="17,24 9,7 25,7" fill={primary} />
                </svg>
              </div>

              {/* Rotating Wheel */}
              <div className="relative w-[250px] h-[250px] sm:w-[272px] sm:h-[272px]">
                <svg viewBox="0 0 400 400" className="w-full h-full drop-shadow-[0_10px_22px_rgba(0,0,0,0.45)]">
                  <defs>
                    <linearGradient id="goldRimGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#fef08a" />
                      <stop offset="45%" stopColor={gold} />
                      <stop offset="100%" stopColor="#b45309" />
                    </linearGradient>
                    <radialGradient id="hubGrad" cx="35%" cy="30%" r="70%">
                      <stop offset="0%" stopColor="#fef9c3" />
                      <stop offset="55%" stopColor={gold} />
                      <stop offset="100%" stopColor="#b45309" />
                    </radialGradient>
                  </defs>

                  {/* Outer Golden Rim */}
                  <circle cx="200" cy="200" r="196" fill="url(#goldRimGrad)" />
                  <circle cx="200" cy="200" r="181" fill="#3a0d29" />

                  {/* Twinkling Rim Bulbs */}
                  {marqueeBulbs.map((b) => (
                    <circle
                      key={b.idx}
                      cx={b.x}
                      cy={b.y}
                      r={b.idx % 2 === 0 ? 4.4 : 3.5}
                      fill={b.idx % 2 === 0 ? '#fffbeb' : '#fde047'}
                      className={isSpinning ? 'animate-pulse' : ''}
                    />
                  ))}

                  {/* Rotating Wedge Group */}
                  <g
                    style={{
                      transformOrigin: '200px 200px',
                      transform: `rotate(${rotation}deg)`,
                      transition: isSpinning
                        ? 'transform 4.6s cubic-bezier(0.12, 0.85, 0.14, 1)'
                        : 'none',
                    }}
                  >
                    {wheelSlices.map(({ seg, d, fill, textColor, rotationAngle, lines, glyph, sliceDeg }) => {
                      const fontSize = sliceDeg < 42 ? 12.5 : lines.length > 1 ? 14 : 15;
                      return (
                        <g key={seg.id}>
                          <path d={d} fill={fill} stroke={gold} strokeWidth="1.6" />
                          <g transform={`rotate(${rotationAngle} 200 200)`}>
                            <text
                              x="200"
                              y="66"
                              textAnchor="middle"
                              fill={textColor}
                              fontSize={fontSize}
                              fontWeight="800"
                              style={{ fontFamily: 'system-ui, sans-serif' }}
                            >
                              {lines.map((line, lineIdx) => (
                                <tspan key={lineIdx} x="200" dy={lineIdx === 0 ? 0 : fontSize + 2}>
                                  {line}
                                </tspan>
                              ))}
                            </text>
                            <text x="200" y={lines.length > 1 ? 108 : 96} textAnchor="middle" fontSize="18">
                              {glyph}
                            </text>
                          </g>
                        </g>
                      );
                    })}
                  </g>

                  {/* Center SPIN Hub */}
                  <g
                    onClick={() => handleSpinSubmit()}
                    className="cursor-pointer"
                    role="button"
                    aria-label="Spin wheel"
                  >
                    <circle cx="200" cy="200" r="42" fill="#ffffff" opacity="0.25" />
                    <circle cx="200" cy="200" r="38" fill="url(#hubGrad)" stroke="#ffffff" strokeWidth="2.5" />
                    <text
                      x="200"
                      y="206"
                      textAnchor="middle"
                      fill={secondary}
                      fontSize={(settings.hub_text || 'SPIN').length > 5 ? '14' : '19'}
                      fontWeight="900"
                      letterSpacing="1"
                    >
                      {settings.hub_text || 'SPIN'}
                    </text>
                  </g>
                </svg>
              </div>

              {/* 3D Pedestal Base beneath Wheel */}
              <div
                className="-mt-3 w-44 h-5 rounded-full border-2 shadow-lg flex items-center justify-around px-4"
                style={{
                  background: `linear-gradient(180deg, ${primary} 0%, ${secondary} 100%)`,
                  borderColor: `${gold}cc`,
                }}
              >
                {[0, 1, 2, 3, 4, 5].map((dot) => (
                  <span key={dot} className="w-1.5 h-1.5 rounded-full bg-amber-200/80" />
                ))}
              </div>
            </div>

            {/* Lead Capture Form */}
            <form onSubmit={handleSpinSubmit} className="space-y-2 pt-0.5 text-xs">
              {errorMsg && (
                <div className="p-2.5 bg-red-950/90 border border-red-400/60 text-red-100 rounded-xl text-[11px] font-semibold flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {/* Name Input */}
              <div className="relative">
                <User className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2" style={{ color: primary }} />
                <input
                  type="text"
                  required
                  disabled={isSpinning || isSubmitting}
                  placeholder={settings.name_placeholder || 'Your Full Name (e.g. Mrs. Imran)'}
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (errorMsg) setErrorMsg('');
                  }}
                  className="w-full h-10 pl-10 pr-3.5 bg-white text-gray-900 rounded-full font-semibold text-xs border-2 border-white/80 focus:outline-none focus:border-amber-300 shadow-sm placeholder:text-gray-400"
                />
              </div>

              {/* Email Input */}
              <div className="relative">
                <Mail className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2" style={{ color: primary }} />
                <input
                  type="email"
                  required
                  disabled={isSpinning || isSubmitting}
                  placeholder={settings.email_placeholder || 'Email Address (e.g. name@gmail.com)'}
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (errorMsg) setErrorMsg('');
                  }}
                  className="w-full h-10 pl-10 pr-3.5 bg-white text-gray-900 rounded-full font-semibold text-xs border-2 border-white/80 focus:outline-none focus:border-amber-300 shadow-sm placeholder:text-gray-400"
                />
              </div>

              {/* Pakistani Phone Input */}
              <div className="relative flex items-center bg-white rounded-full border-2 border-white/80 focus-within:border-amber-300 shadow-sm h-10 px-3.5 gap-2">
                <Phone className="w-4 h-4 shrink-0" style={{ color: primary }} />
                <span className="text-[11px] font-extrabold text-gray-700 border-r border-gray-200 pr-2 shrink-0 flex items-center gap-1.5">
                  <svg width="16" height="11" viewBox="0 0 16 11" className="rounded-[2px] border border-gray-200 shrink-0" aria-hidden="true">
                    <rect width="4" height="11" fill="#ffffff" />
                    <rect x="4" width="12" height="11" fill="#01411C" />
                    <circle cx="10.2" cy="5.5" r="2.7" fill="#ffffff" />
                    <circle cx="10.9" cy="4.9" r="2.2" fill="#01411C" />
                    <polygon points="11.6,4.1 11.9,4.9 12.7,4.9 12.1,5.4 12.3,6.2 11.6,5.7 10.9,6.2 11.1,5.4 10.5,4.9 11.3,4.9" fill="#ffffff" />
                  </svg>
                  PK
                </span>
                <input
                  type="tel"
                  required
                  disabled={isSpinning || isSubmitting}
                  placeholder={settings.phone_placeholder || '03XX XXXXXXX'}
                  value={phone}
                  onChange={(e) => {
                    setPhone(e.target.value);
                    if (errorMsg) setErrorMsg('');
                  }}
                  className="w-full bg-transparent text-gray-900 font-bold text-xs focus:outline-none placeholder:text-gray-400"
                />
              </div>

              {/* Spin CTA Button */}
              <button
                type="submit"
                disabled={isSpinning || isSubmitting}
                className="w-full h-11 rounded-full font-extrabold text-sm text-white shadow-xl transition transform active:scale-97 flex items-center justify-center gap-2 border-2 disabled:opacity-70"
                style={{
                  background: `linear-gradient(90deg, ${gold} 0%, ${primary} 55%, ${secondary} 100%)`,
                  borderColor: '#fef08a',
                  boxShadow: `0 6px 20px ${gold}55`,
                }}
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Verifying Details...</span>
                  </>
                ) : isSpinning ? (
                  <>
                    <Sparkles className="w-4 h-4 animate-spin" />
                    <span>Good Luck! Spinning...</span>
                  </>
                ) : (
                  <>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className="shrink-0" aria-hidden="true">
                      <circle cx="12" cy="12" r="9.5" />
                      <circle cx="12" cy="12" r="2.2" fill="currentColor" />
                      <line x1="12" y1="2.5" x2="12" y2="9.8" />
                      <line x1="12" y1="14.2" x2="12" y2="21.5" />
                      <line x1="2.5" y1="12" x2="9.8" y2="12" />
                      <line x1="14.2" y1="12" x2="21.5" y2="12" />
                      <line x1="5.3" y1="5.3" x2="10.4" y2="10.4" />
                      <line x1="13.6" y1="13.6" x2="18.7" y2="18.7" />
                      <line x1="18.7" y1="5.3" x2="13.6" y2="10.4" />
                      <line x1="10.4" y1="13.6" x2="5.3" y2="18.7" />
                    </svg>
                    <span>{settings.button_text || 'Spin Now'}</span>
                    <ChevronRight className="w-4 h-4" />
                  </>
                )}
              </button>

              <p className="text-[10px] text-center text-pink-100/75 pt-0.5">
                {settings.footer_note || '1 Free Spin Daily • Verified Details Required'}
              </p>
            </form>
          </div>
        ) : (
          /* ===================== SCREEN 2: CONGRATULATIONS PRIZE CARD ===================== */
          <div className="relative z-10 overflow-y-auto px-5 pt-6 pb-5 text-center space-y-3 animate-fadeIn">
            <div className="pb-2">
              <h3 className="text-2xl sm:text-3xl font-serif font-extrabold italic text-amber-300 drop-shadow-md">
                {settings.congrats_title || 'Congratulations!'}
              </h3>
              <p className="text-xs text-pink-100 font-semibold mt-0.5">
                {settings.congrats_subtitle || 'You won'}
              </p>
            </div>

            {/* Ticket Card */}
            <div className="relative bg-[#fffdf9] text-gray-900 rounded-3xl pt-9 pb-4 px-4 shadow-2xl mt-9">
              {/* Floating Gold Gift Badge */}
              <div
                className="absolute -top-7 left-1/2 -translate-x-1/2 w-14 h-14 rounded-full border-4 border-white shadow-xl flex items-center justify-center"
                style={{
                  background: `radial-gradient(circle at 30% 30%, #fef08a 0%, ${gold} 80%)`,
                }}
              >
                <Gift className="w-7 h-7" style={{ color: secondary }} />
              </div>

              <h4 className="text-2xl font-serif font-extrabold" style={{ color: primary }}>
                {wonPrize.winTitle}
              </h4>

              <p className="text-xs text-gray-600 mt-1 leading-relaxed max-w-xs mx-auto">
                {wonPrize.winDescription}
              </p>

              {/* Minimum Spend Pill */}
              <div className="inline-flex items-center gap-1.5 mt-2.5 px-3 py-1 rounded-full bg-pink-50 border border-pink-200 text-[11px] font-bold text-[#872b64]">
                <ShoppingBag className="w-3.5 h-3.5" />
                <span>
                  {wonPrize.minSpend > 0
                    ? `Min. order Rs. ${Number(wonPrize.minSpend).toLocaleString()}`
                    : 'No minimum order required!'}
                </span>
              </div>

              {/* Dark Plum Countdown Box */}
              <div
                className="mt-3.5 rounded-2xl p-3 text-white shadow-inner"
                style={{ backgroundColor: secondary }}
              >
                <div className="flex items-center justify-center gap-1.5 text-[10px] font-extrabold uppercase tracking-widest text-amber-300 mb-2">
                  <Clock className="w-3.5 h-3.5" />
                  <span>EXPIRES IN</span>
                </div>

                <div className="flex items-center justify-center gap-2">
                  {[
                    { val: countdown.hrs, lbl: 'HRS' },
                    { val: countdown.min, lbl: 'MIN' },
                    { val: countdown.sec, lbl: 'SEC' },
                  ].map((unit, idx) => (
                    <React.Fragment key={unit.lbl}>
                      <div className="flex flex-col items-center">
                        <div className="w-11 h-10 rounded-xl bg-[#fff8ef] text-gray-900 font-extrabold text-lg flex items-center justify-center shadow-sm font-mono">
                          {unit.val}
                        </div>
                        <span className="text-[9px] font-bold text-pink-200/80 mt-1">{unit.lbl}</span>
                      </div>
                      {idx < 2 && <span className="text-amber-300 font-extrabold text-lg -mt-4">:</span>}
                    </React.Fragment>
                  ))}
                </div>
              </div>

              {/* Ticket Notch Divider */}
              <div className="relative my-4 flex items-center">
                <div
                  className="w-5 h-5 rounded-full -ml-6 shrink-0"
                  style={{ backgroundColor: secondary }}
                />
                <div className="flex-1 border-t-2 border-dashed border-gray-200 mx-1" />
                <div
                  className="w-5 h-5 rounded-full -mr-6 shrink-0"
                  style={{ backgroundColor: secondary }}
                />
              </div>

              {/* Prize Code + Copy */}
              <div className="flex items-center justify-between gap-2 px-1">
                <div className="text-left">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 block">
                    PRIZE CODE
                  </span>
                  <span className="font-mono font-extrabold text-lg tracking-wider" style={{ color: secondary }}>
                    {wonPrize.couponCode}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="px-4 py-2 rounded-full text-xs font-extrabold text-white transition flex items-center gap-1.5 shadow-sm active:scale-95"
                  style={{ backgroundColor: copied ? '#16a34a' : secondary }}
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5" /> Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" /> Copy
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Redeem CTA */}
            <button
              type="button"
              onClick={handleRedeemAndShop}
              className="w-full py-3 rounded-full font-extrabold text-sm shadow-xl transition active:scale-97 flex items-center justify-center gap-1.5"
              style={{
                background: `linear-gradient(180deg, #fef08a 0%, ${gold} 100%)`,
                color: secondary,
              }}
            >
              <span>{settings.redeem_button_text || 'Redeem & Shop Now'}</span>
              <ChevronRight className="w-4 h-4" />
            </button>

            <div className="space-y-1 pt-0.5">
              <p className="text-[10px] text-amber-200/90 font-semibold">
                {settings.daily_limit_note || '1 Daily Free Spin Used • Come back tomorrow for another spin!'}
              </p>
              <button
                type="button"
                onClick={handleClose}
                className="text-xs text-white/80 hover:text-white underline font-medium"
              >
                {settings.later_button_text || "I'll use it later"}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
