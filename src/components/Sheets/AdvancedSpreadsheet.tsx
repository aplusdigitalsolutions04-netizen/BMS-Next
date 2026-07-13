'use client'

import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Workbook } from "@fortune-sheet/react";
import "@fortune-sheet/react/dist/index.css";
import axios from 'axios';
import { ChevronLeft, Loader2, Check } from 'lucide-react';
import toast from 'react-hot-toast';
import { useApp } from '../../store/AppContext';

interface AdvancedSpreadsheetProps {
  sheetId: string;
  onBack: () => void;
}

export default function AdvancedSpreadsheet({ sheetId, onBack }: AdvancedSpreadsheetProps) {
  const { state } = useApp();
  const { darkMode } = state;

  const [loading, setLoading] = useState(true);
  const [sheetName, setSheetName] = useState('');
  const [initialData, setInitialData] = useState<any[]>([]);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved'>('idle');

  const isInitialMount = useRef(true);
  // Tracks the most recent unsaved data/name so a refresh/close/navigate-away between
  // an edit and its save request completing can still flush it instead of losing the edit.
  const pendingDataRef = useRef<any[] | null>(null);
  const pendingNameRef = useRef('');
  const hasPendingSaveRef = useRef(false);
  // Every edit fires a save immediately (no debounce -- zero window where an edit exists
  // only in memory). If a save is already in flight, we just remember to run one more
  // right after it finishes, instead of firing overlapping requests.
  const savingInFlightRef = useRef(false);
  const needsAnotherSaveRef = useRef(false);

  // Fetch data on mount
  useEffect(() => {
    async function loadData() {
      try {
        setLoading(true);
        const res = await axios.get(`/api/advanced-sheets/${sheetId}`);
        setSheetName(res.data.name);
        const data = typeof res.data.data === 'string' ? JSON.parse(res.data.data) : res.data.data;
        
        const validData = Array.isArray(data) && data.length > 0 ? data : [{
          name: "Sheet1",
          color: "",
          status: 1,
          order: 0,
          celldata: [],
          config: {},
          index: "sheet_01",
        }];
        
        const sanitizedData = validData.map((sheet: any) => ({
          ...sheet,
          id: sheet.id || sheet.index || `sheet_${Math.random().toString(36).substring(2, 9)}`,
          row: sheet.row || 84,
          column: sheet.column || 60,
          defaultRowHeight: 19,
          defaultColWidth: 73,
          scrollTop: 0,
          scrollLeft: 0
        }));
        
        setInitialData(sanitizedData);
        pendingDataRef.current = sanitizedData;
        pendingNameRef.current = res.data.name;
      } catch (err) {
        toast.error('Failed to load workbook');
        onBack();
      } finally {
        setLoading(false);
        // Allow a short delay for FortuneSheet to mount before tracking changes
        setTimeout(() => { isInitialMount.current = false; }, 1000);
      }
    }
    loadData();
  }, [sheetId, onBack]);

  // Flushes whatever is currently pending. Used on refresh/tab-close/navigate-away so an
  // edit that's still in flight (or about to fire) isn't lost. Modern browsers block/ignore
  // synchronous XHR during unload, so this uses `fetch` with `keepalive: true` -- the
  // browser-supported way to let a request finish after the page starts navigating away
  // (same mechanism `navigator.sendBeacon` uses, but supports PUT + JSON).
  const flushPendingSave = useCallback(() => {
    if (!hasPendingSaveRef.current) return;
    hasPendingSaveRef.current = false;
    const token = localStorage.getItem('authToken');
    fetch(`/api/advanced-sheets/${sheetId}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ data: pendingDataRef.current, name: pendingNameRef.current }),
      keepalive: true,
    }).catch(() => {});
  }, [sheetId]);

  useEffect(() => {
    function onVisibilityChange() {
      if (document.visibilityState === 'hidden') flushPendingSave();
    }
    window.addEventListener('beforeunload', flushPendingSave);
    window.addEventListener('pagehide', flushPendingSave);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('beforeunload', flushPendingSave);
      window.removeEventListener('pagehide', flushPendingSave);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      flushPendingSave(); // flush on unmount too (e.g. clicking "back" to the workbook list)
    };
  }, [flushPendingSave]);

  // Fires the actual save request. If one is already running, it just flags that another
  // save is needed right after -- so a change made mid-request is never dropped, and we
  // never have two save requests racing each other for the same sheet.
  const performSave = useCallback(async () => {
    if (savingInFlightRef.current) {
      needsAnotherSaveRef.current = true;
      return;
    }
    savingInFlightRef.current = true;
    setSaveState('saving');
    try {
      await axios.put(`/api/advanced-sheets/${sheetId}`, {
        data: pendingDataRef.current,
        name: pendingNameRef.current,
      });
      hasPendingSaveRef.current = false;
      setSaveState('saved');
      setTimeout(() => setSaveState('idle'), 1500);
    } catch {
      toast.error('Failed to save workbook');
      setSaveState('idle');
    } finally {
      savingInFlightRef.current = false;
      if (needsAnotherSaveRef.current) {
        needsAnotherSaveRef.current = false;
        performSave();
      }
    }
  }, [sheetId]);

  // Reads pendingNameRef instead of the `sheetName` state so this never needs `sheetName`
  // as a dependency -- keeping scheduleSave (and anything built on it) stable across renders.
  // That stability matters: FortuneSheet's onChange prop is rebound whenever its identity
  // changes, and that rebind was itself re-firing onChange -- with saveState re-rendering
  // this component 3x per save (saving -> saved -> idle) and no debounce, an unstable
  // handleSheetChange turned that into an infinite save loop.
  const scheduleSave = useCallback((newData: any[] | null, newName?: string) => {
    if (isInitialMount.current) return; // Prevent saving on initial render

    if (newName !== undefined) pendingNameRef.current = newName;
    if (newData) pendingDataRef.current = newData; // name-only changes pass null -- keep last known data
    hasPendingSaveRef.current = true;

    performSave(); // fire immediately -- no debounce, no window where the edit only lives in memory
  }, [performSave]);

  const handleNameChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newName = e.target.value;
    setSheetName(newName);
    scheduleSave(null, newName);
  };

  // Stable identity (only depends on scheduleSave, which is itself stable) so FortuneSheet
  // never sees this prop change and never has a reason to rebind/re-fire onChange.
  const handleSheetChange = useCallback((data: any[]) => {
    // FortuneSheet's onChange provides the sheets, but it DELETES the 1D 'celldata' array 
    // and only maintains the 2D 'data' matrix in memory. 
    // However, when initializing, FortuneSheet completely ignores 'data' and ONLY reads 'celldata'!
    // We must rebuild 'celldata' from 'data' before saving to the database, or it will load as blank.
    const dataToSave = data.map((sheet) => {
      const newCelldata: any[] = [];
      if (sheet.data && Array.isArray(sheet.data)) {
        for (let r = 0; r < sheet.data.length; r++) {
          if (!sheet.data[r]) continue;
          for (let c = 0; c < sheet.data[r].length; c++) {
            const v = sheet.data[r][c];
            if (v != null) {
              newCelldata.push({ r, c, v });
            }
          }
        }
      }
      return {
        ...sheet,
        celldata: newCelldata.length > 0 ? newCelldata : sheet.celldata,
        data: undefined // Do not save the massive 2D matrix to DB to save space, FortuneSheet will rebuild it on load
      };
    });

    scheduleSave(dataToSave);
  }, [scheduleSave]);

  if (loading) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center h-full min-h-[500px]">
        <Loader2 size={32} className="animate-spin text-emerald-500 mb-4" />
        <p className={darkMode ? 'text-gray-400' : 'text-gray-500'}>Loading workbook...</p>
      </div>
    );
  }

  return (
    // Use absolute positioning within the parent main container to ensure it fills exactly to the bottom.
    // onWheel stops scroll events from bubbling to the outer <main> (which has overflow-y-auto) --
    // otherwise once main's scrollTop shifts even slightly, it starts swallowing scroll-up gestures
    // instead of letting FortuneSheet's own canvas scroll, making "scroll up" appear stuck.
    <div
      className="absolute inset-0 flex flex-col w-full h-full bg-white dark:bg-gray-900"
      onWheel={(e) => e.stopPropagation()}
    >
      {/* Top Toolbar */}
      <div className={`flex items-center gap-4 px-4 py-3 border-b shrink-0 z-10 ${darkMode ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-200'}`}>
        <button
          onClick={onBack}
          className={`p-2 rounded-xl transition ${darkMode ? 'hover:bg-gray-700 text-gray-400' : 'hover:bg-gray-100 text-gray-500'}`}
          title="Back to Dashboard"
        >
          <ChevronLeft size={20} />
        </button>
        <div className="flex flex-col">
          <input
            value={sheetName}
            onChange={handleNameChange}
            className={`font-bold text-lg bg-transparent outline-none ${darkMode ? 'text-white' : 'text-gray-900'}`}
            placeholder="Untitled Workbook"
          />
          <div className={`text-xs flex items-center gap-1.5 mt-0.5 ${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>
            {saveState === 'saving' && <><Loader2 size={12} className="animate-spin" /> Saving...</>}
            {saveState === 'saved' && <><Check size={12} className="text-emerald-500" /> Saved</>}
            {saveState === 'idle' && <span>All changes saved</span>}
          </div>
        </div>
      </div>

      {/* Spreadsheet Container */}
      <div className="flex-1 relative w-full h-full">
        <style>{`
          .fortune-add-row { display: none !important; }
        `}</style>
        <div style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}>
          <Workbook
            data={initialData}
            onChange={handleSheetChange}
            lang="en"
            currency="₹"
          />
        </div>
      </div>
    </div>
  );
}
