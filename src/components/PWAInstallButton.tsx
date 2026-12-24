import React, { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'compact' | 'card';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'compact',
}) => {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    if (variant === 'card') {
      return (
        <div className="text-xs font-medium text-emerald-400">
          Installed on this device
        </div>
      );
    }
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
    } else {
      setShowGuide(true);
    }
  };

  const buttonLabel = isInstallable
    ? 'Install App'
    : isIOS
      ? 'Add to Home'
      : 'Install App';

  if (variant === 'compact' && !isInstallable && !isIOS && !isAndroid) {
    return null;
  }

  return (
    <>
      {variant === 'card' ? (
        <button
          onClick={handleClick}
          className="h-10 px-4 rounded-lg bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-hover)] text-[#0B0D11] text-xs font-bold flex items-center gap-2 whitespace-nowrap touch-manipulation"
        >
          <Download className="w-4 h-4" />
          <span>{buttonLabel}</span>
        </button>
      ) : (
        <button
          onClick={handleClick}
          className="h-9 px-3 rounded-md bg-[#181E2B] hover:bg-[#222B3C] border border-[#2A3346] text-xs font-semibold text-white flex items-center gap-1.5 whitespace-nowrap touch-manipulation"
          title="Install Sonora Studio on your home screen"
        >
          <Smartphone className="w-3.5 h-3.5 text-[var(--studio-accent-text)]" />
          <span>{buttonLabel}</span>
        </button>
      )}

      {showGuide && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-xl bg-[#12161F] border border-[#283247] p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-base font-bold text-white">
                {isIOS ? 'Install on iPhone / iPad' : 'Install on Android Home Screen'}
              </h3>
              <button
                onClick={() => setShowGuide(false)}
                className="w-8 h-8 rounded-md bg-[#1B2230] text-[#9AA6BD] hover:text-white flex items-center justify-center"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {isIOS ? (
              <p className="text-xs leading-relaxed text-[#CBD5E1]">
                1. Tap the <strong>Share</strong> button in the Safari toolbar.<br />
                2. Scroll down and tap <strong>Add to Home Screen</strong>.<br />
                3. Tap <strong>Add</strong> to launch Sonora Studio full-screen.
              </p>
            ) : (
              <p className="text-xs leading-relaxed text-[#CBD5E1]">
                1. Open the browser menu (<strong>⋮</strong>) in Chrome.<br />
                2. Tap <strong>Add to Home screen</strong> or <strong>Install app</strong>.<br />
                3. Launch Sonora Studio full-screen directly from your phone with offline caching.
              </p>
            )}
            <button
              onClick={() => setShowGuide(false)}
              className="w-full h-10 rounded-lg bg-[var(--studio-accent)] hover:bg-[var(--studio-accent-hover)] text-[#0B0D11] text-xs font-bold"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
};
