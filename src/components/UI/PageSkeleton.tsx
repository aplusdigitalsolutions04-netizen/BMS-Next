'use client'

// Placeholder shown while the first data load runs: same rhythm as a typical page
// (title row, stat cards, two content cards) with a soft shimmer.
export default function PageSkeleton({ darkMode }: { darkMode: boolean }) {
  const block = darkMode ? 'bg-gray-800' : 'skeleton';
  const card = `rounded-2xl border ${darkMode ? 'bg-gray-900 border-gray-800' : 'bg-white border-stone-200'}`;
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading">
      <div className="space-y-2">
        <div className={`h-7 w-64 rounded-lg ${block} ${darkMode ? 'animate-pulse' : ''}`} />
        <div className={`h-4 w-40 rounded-lg ${block} ${darkMode ? 'animate-pulse' : ''}`} />
      </div>
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
        {[0, 1, 2, 3].map(i => (
          <div key={i} className={`${card} p-4 sm:p-5 flex items-center gap-4`}>
            <div className={`w-12 h-12 rounded-full ${block} ${darkMode ? 'animate-pulse' : ''}`} />
            <div className="flex-1 space-y-2">
              <div className={`h-6 w-14 rounded-md ${block} ${darkMode ? 'animate-pulse' : ''}`} />
              <div className={`h-3 w-24 rounded-md ${block} ${darkMode ? 'animate-pulse' : ''}`} />
            </div>
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
        {[0, 1].map(i => (
          <div key={i} className={`${card} p-6 space-y-4`}>
            <div className={`h-5 w-40 rounded-md ${block} ${darkMode ? 'animate-pulse' : ''}`} />
            <div className={`h-48 w-full rounded-xl ${block} ${darkMode ? 'animate-pulse' : ''}`} />
          </div>
        ))}
      </div>
    </div>
  );
}
