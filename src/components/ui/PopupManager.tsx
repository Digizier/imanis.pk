'use client';

import React, { useState, useEffect } from 'react';
import WelcomePopup from '@/components/ui/WelcomePopup';
import SpinWheelPopup, { PublicSpinSegment, PublicSpinSettings } from '@/components/ui/SpinWheelPopup';

interface PopupConfigResponse {
  activeMode: 'welcome' | 'spin' | 'none';
  shouldShow: boolean;
  welcomeSettings?: any;
  spinSettings?: PublicSpinSettings;
  segments?: PublicSpinSegment[];
}

export default function PopupManager() {
  const [config, setConfig] = useState<PopupConfigResponse | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/popup/config', { cache: 'no-store' })
      .then((res) => res.json())
      .then((data: PopupConfigResponse) => {
        if (active) {
          setConfig(data);
        }
      })
      .catch(() => {
        // Silent fail so storefront never breaks
      });

    return () => {
      active = false;
    };
  }, []);

  if (!config || !config.shouldShow || config.activeMode === 'none') {
    return null;
  }

  if (config.activeMode === 'welcome') {
    return <WelcomePopup initialSettings={config.welcomeSettings} />;
  }

  if (config.activeMode === 'spin' && config.spinSettings && config.segments && config.segments.length >= 2) {
    return <SpinWheelPopup settings={config.spinSettings} segments={config.segments} />;
  }

  return null;
}
