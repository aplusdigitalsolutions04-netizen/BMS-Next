'use client'

import React from 'react';
import { Sun, Moon, PanelLeft, PanelLeftClose, Sparkles, Rows3, Type, RotateCcw } from 'lucide-react';
import toast from 'react-hot-toast';
import { useApp } from '../../store/AppContext';
import { usePreferences, setPreferences, resetPreferences, type Density, type TextSize } from '../../hooks/usePreferences';

// A row of mutually exclusive choices, drawn as a segmented control.
function Choice<T extends string | boolean>({ value, options, onChange, darkMode }: {
  value: T;
  options: { value: T; label: string; icon?: React.ReactNode }[];
  onChange: (v: T) => void;
  darkMode: boolean;
}) {
  return (
    <div className={`inline-flex flex-wrap gap-1 p-1 rounded-xl border ${darkMode ? 'border-gray-700 bg-gray-900/40' : 'border-gray-200 bg-gray-50'}`}>
      {options.map(o => {
        const active = o.value === value;
        return (
          <button
            key={String(o.value)}
            type="button"
            onClick={() => onChange(o.value)}
            aria-pressed={active}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-sm font-medium transition ${
              active
                ? 'bg-blue-600 text-white shadow-sm'
                : darkMode ? 'text-gray-300 hover:bg-gray-700' : 'text-gray-600 hover:bg-white'
            }`}
          >
            {o.icon}{o.label}
          </button>
        );
      })}
    </div>
  );
}

export default function Preferences() {
  const { state, dispatch } = useApp();
  const { darkMode, sidebarOpen } = state;
  const prefs = usePreferences();

  const cardBg = darkMode ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-200';
  const textPrimary = darkMode ? 'text-white' : 'text-gray-900';
  const textSecondary = darkMode ? 'text-gray-400' : 'text-gray-500';

  const rows: { icon: React.ReactNode; title: string; desc: string; control: React.ReactNode }[] = [
    {
      icon: <PanelLeft size={18} />,
      title: 'Sidebar',
      desc: 'Keep the menu open all the time, or let it stay slim and open when you point at it.',
      control: (
        <Choice<boolean>
          darkMode={darkMode}
          value={sidebarOpen}
          options={[
            { value: true, label: 'Always open', icon: <PanelLeft size={15} /> },
            { value: false, label: 'Auto-hide', icon: <PanelLeftClose size={15} /> },
          ]}
          onChange={v => { if (v !== sidebarOpen) dispatch({ type: 'TOGGLE_SIDEBAR' }); }}
        />
      ),
    },
    {
      icon: darkMode ? <Moon size={18} /> : <Sun size={18} />,
      title: 'Theme',
      desc: 'Light or dark. Both use the emerald glass look.',
      control: (
        <Choice<boolean>
          darkMode={darkMode}
          value={darkMode}
          options={[
            { value: false, label: 'Light', icon: <Sun size={15} /> },
            { value: true, label: 'Dark', icon: <Moon size={15} /> },
          ]}
          onChange={v => { if (v !== darkMode) dispatch({ type: 'TOGGLE_DARK_MODE' }); }}
        />
      ),
    },
    {
      icon: <Sparkles size={18} />,
      title: 'Animations',
      desc: 'Turn motion off for a calmer screen or a slower computer.',
      control: (
        <Choice<boolean>
          darkMode={darkMode}
          value={prefs.motion}
          options={[{ value: true, label: 'On' }, { value: false, label: 'Off' }]}
          onChange={v => setPreferences({ motion: v })}
        />
      ),
    },
    {
      icon: <Rows3 size={18} />,
      title: 'Density',
      desc: 'Compact fits more rows and cards on the screen.',
      control: (
        <Choice<Density>
          darkMode={darkMode}
          value={prefs.density}
          options={[{ value: 'comfortable', label: 'Comfortable' }, { value: 'compact', label: 'Compact' }]}
          onChange={v => setPreferences({ density: v })}
        />
      ),
    },
    {
      icon: <Type size={18} />,
      title: 'Text size',
      desc: 'Make everything a little smaller or larger.',
      control: (
        <Choice<TextSize>
          darkMode={darkMode}
          value={prefs.textSize}
          options={[{ value: 'small', label: 'Small' }, { value: 'default', label: 'Default' }, { value: 'large', label: 'Large' }]}
          onChange={v => setPreferences({ textSize: v })}
        />
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className={`${cardBg} rounded-2xl border overflow-hidden`}>
        <div className={`px-6 py-4 border-b flex items-center justify-between gap-3 ${darkMode ? 'border-gray-700 bg-gray-800/50' : 'border-gray-200 bg-gray-50'}`}>
          <div>
            <h3 className={`font-semibold ${textPrimary}`}>My preferences</h3>
            <p className={`text-xs ${textSecondary}`}>Saved on this browser. They change only how the app looks and behaves for you.</p>
          </div>
          <button
            type="button"
            onClick={() => {
              resetPreferences();
              if (!sidebarOpen) { /* default is auto-hide: already there */ } else dispatch({ type: 'TOGGLE_SIDEBAR' });
              if (darkMode) dispatch({ type: 'TOGGLE_DARK_MODE' });
              toast.success('Preferences reset');
            }}
            className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-sm transition ${darkMode ? 'border-gray-600 text-gray-300 hover:bg-gray-700' : 'border-gray-300 text-gray-600 hover:bg-white'}`}
          >
            <RotateCcw size={15} /> Reset
          </button>
        </div>
        <div className="divide-y divide-gray-200/60">
          {rows.map(r => (
            <div key={r.title} className="px-6 py-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex items-start gap-3 min-w-0">
                <div className="text-blue-500 mt-0.5">{r.icon}</div>
                <div>
                  <p className={`text-sm font-semibold ${textPrimary}`}>{r.title}</p>
                  <p className={`text-xs mt-0.5 max-w-md ${textSecondary}`}>{r.desc}</p>
                </div>
              </div>
              <div className="flex-shrink-0">{r.control}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
