import React from 'react';
import {
  Home,
  Wand2,
  Grid3X3,
  Piano,
  Layers,
  Sliders,
  AudioLines,
  Settings,
} from 'lucide-react';
import { NavSection } from '../types/studio';

interface NavigationRailProps {
  activeSection: NavSection;
  isLandscapeLayout: boolean;
  onSelectSection: (section: NavSection) => void;
}

const NAV_ITEMS: {
  id: NavSection;
  label: string;
  mobileLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'home', label: 'Home', mobileLabel: 'Home', icon: Home },
  { id: 'ai-studio', label: 'AI Studio', mobileLabel: 'AI', icon: Wand2 },
  { id: 'beat-maker', label: 'Beat Maker', mobileLabel: 'Beats', icon: Grid3X3 },
  { id: 'piano-roll', label: 'Piano Roll', mobileLabel: 'Keys', icon: Piano },
  { id: 'playlist', label: 'Playlist', mobileLabel: 'Track', icon: Layers },
  { id: 'instruments', label: 'Instruments', mobileLabel: 'Synth', icon: AudioLines },
  { id: 'mixer', label: 'Mixer', mobileLabel: 'Mixer', icon: Sliders },
  { id: 'settings', label: 'Settings', mobileLabel: 'Setup', icon: Settings },
];

export const NavigationRail: React.FC<NavigationRailProps> = ({
  activeSection,
  isLandscapeLayout,
  onSelectSection,
}) => {
  return (
    <>
      {/* Left Studio Rail (always shown in Landscape or Desktop) */}
      <aside
        className={`${
          isLandscapeLayout ? 'flex' : 'hidden lg:flex'
        } flex-col w-[76px] sm:w-[88px] shrink-0 bg-[#0E121A] border-r border-[#222A39] py-2 px-1.5 gap-1 select-none overflow-y-auto`}
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeSection === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onSelectSection(item.id)}
              className={`w-full min-h-[46px] sm:min-h-[54px] rounded-lg flex flex-col items-center justify-center gap-0.5 px-1 transition-colors shrink-0 ${
                active
                  ? 'bg-[var(--studio-accent-soft)] text-[var(--studio-accent-text)] border border-[var(--studio-accent)]/40'
                  : 'text-[#8C98B0] hover:text-white hover:bg-[#161C28] border border-transparent'
              }`}
            >
              <Icon className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
              <span className="text-[10px] sm:text-[11px] font-medium leading-none whitespace-nowrap">
                {item.label}
              </span>
            </button>
          );
        })}
      </aside>

      {/* Portrait Mobile Bottom Thumb Bar (only shown in non-landscape narrow viewports) */}
      {!isLandscapeLayout && (
        <nav
          aria-label="Studio Sections"
          className="lg:hidden fixed bottom-0 left-0 right-0 z-40 min-h-16 bg-[#0E121A]/95 backdrop-blur-md border-t border-[#222A39] grid grid-cols-8 items-center px-0.5 safe-bottom"
        >
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onSelectSection(item.id)}
                className={`min-h-[44px] h-full flex flex-col items-center justify-center gap-0.5 rounded-md transition-colors ${
                  active
                    ? 'text-[var(--studio-accent-text)]'
                    : 'text-[#8492AA] hover:text-white'
                }`}
              >
                <Icon className="w-[18px] h-[18px] shrink-0" />
                <span className="text-[10px] font-medium tracking-tight whitespace-nowrap">
                  {item.mobileLabel}
                </span>
              </button>
            );
          })}
        </nav>
      )}
    </>
  );
};
