'use client'

import { useApp } from '../../store/AppContext';

interface EmptyStateProps {
  icon: React.ReactNode;
  title: string;
  hint?: string;
  actionLabel?: string;
  onAction?: () => void;
}

// Shared "nothing here yet" block: round icon, one line saying what this is, optional button.
export default function EmptyState({ icon, title, hint, actionLabel, onAction }: EmptyStateProps) {
  const { state } = useApp();
  const { darkMode } = state;
  return (
    <div className="flex flex-col items-center justify-center text-center py-8 animate-card-in">
      <span className={`w-12 h-12 rounded-full flex items-center justify-center mb-3 ${
        darkMode ? 'bg-gray-800 text-gray-400' : 'bg-stone-100 text-stone-500'
      }`}>
        {icon}
      </span>
      <p className={`text-sm font-medium ${darkMode ? 'text-gray-200' : 'text-stone-800'}`}>{title}</p>
      {hint && <p className={`text-xs mt-1 max-w-[16rem] ${darkMode ? 'text-gray-500' : 'text-stone-400'}`}>{hint}</p>}
      {actionLabel && onAction && (
        <button
          onClick={onAction}
          className={`mt-3 text-xs font-semibold px-3 py-1.5 rounded-lg border transition ${
            darkMode ? 'border-gray-700 text-gray-200 hover:bg-gray-800' : 'border-stone-200 text-stone-700 hover:bg-stone-50'
          }`}
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}
