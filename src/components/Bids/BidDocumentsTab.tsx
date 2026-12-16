'use client'

import React, { useEffect, useRef, useState } from 'react';
import axios from 'axios';
import {
  UploadCloud, FileText, Loader2, Paperclip, Eye, X, Hash, Download,
  Sparkles, Edit3, Save, Bold, Italic, Underline, AlignLeft,
  AlignCenter, AlignRight, AlignJustify, Undo2, Redo2, Type, ImagePlus,
  ChevronLeft, Trash2, Clock, ShieldCheck, Search,
} from 'lucide-react';
import { useApp } from '../../store/AppContext';
import toast from 'react-hot-toast';
import { formatDate, getBidTheme } from './utils';
import type { SavedBid } from './types';
import ConfirmModal from '../UI/ConfirmModal';
import Pagination from '../UI/Pagination';
import RequiredDocsChecklist from './RequiredDocsChecklist';
import { downloadFile, previewFile, canPreview } from '../../utils/download';
import { useUploadSettings } from '../../hooks/useUploadSettings';
import { hasPerm } from '../../utils/permissions';
import { notifyDriveWarning } from '../../utils/driveWarning';
import DriveBadge from '../UI/DriveBadge';
import BidChat from './BidChat';
import { expandZips } from '../../utils/zipExtract';
import { useAutomationSettings, bidLockInfo } from '../../hooks/useAutomationSettings';
import { MessagesSquare, Lock, Share2, ArrowRightLeft } from 'lucide-react';
import BidPicker from './BidPicker';
import BidDocShareModal from './BidDocShareModal';

const FONT_FAMILIES = [
  'Arial', 'Times New Roman', 'Georgia', 'Verdana',
  'Segoe UI', 'Courier New', 'Helvetica', 'Calibri',
];
const FONT_SIZES = [8, 9, 10, 11, 12, 13, 14, 16, 18, 20, 22, 24, 28, 32, 36, 48, 72];
const APPROVAL_WINDOW_HOURS = 48;

interface BidDoc {
  id: string;
  title: string;
  firmId: string | null;
  createdOn: string;
  fileName: string | null;
  fileSize: number | null;
  fileType: string | null;
  filePath: string | null;
  onDrive?: boolean | null;
  uploadedBy: string | null;
  uploadDate: string | null;
  firmName: string | null;
  sharedCount?: number;
  shareGroup?: string | null;
  approvalStatus: 'PENDING' | 'APPROVED' | 'REJECTED' | null;
}

function hoursRemaining(uploadDate: string): number {
  const uploaded = new Date(uploadDate).getTime();
  const deadline = uploaded + APPROVAL_WINDOW_HOURS * 60 * 60 * 1000;
  return (deadline - Date.now()) / (1000 * 60 * 60);
}

interface Props {
  savedBids: SavedBid[];
  loadingBids: boolean;
  openGenerateDocFromSavedBid: (bid: SavedBid) => void;
  docsRefreshTrigger: number;
}

export default function BidDocumentsTab({ savedBids, loadingBids, openGenerateDocFromSavedBid, docsRefreshTrigger }: Props) {
  const { state } = useApp();
  const { darkMode } = state;
  const { cardBg, textPrimary, textSecondary, inputClass } = getBidTheme(darkMode);

  const [searchQuery, setSearchQuery]             = useState('');
  const [shareDoc, setShareDoc] = useState<{ doc: BidDoc; mode: 'share' | 'move' } | null>(null);
  const [alsoAddTo, setAlsoAddTo] = useState<string[]>([]);   // other bids that should get the files being uploaded
  const [docSearch, setDocSearch]                 = useState('');   // search inside one bid's documents
  const [bidDocTarget, setBidDocTarget]           = useState<SavedBid | null>(null);
  useEffect(() => { setDocSearch(''); }, [bidDocTarget?.id]);
  const [chatOpen, setChatOpen]                   = useState(false);
  const [unread, setUnread]                       = useState<Record<string, number>>({});
  const [buildingPkg, setBuildingPkg]             = useState(false);
  const automation = useAutomationSettings();
  const lock = bidLockInfo(automation, bidDocTarget?.bidEndDate, state.currentUser?.roleId === 'ADMIN');
  const [bidDocFiles, setBidDocFiles]             = useState<File[]>([]);
  const [dragOver, setDragOver]                   = useState(false);
  const uploadSettings = useUploadSettings();
  const [bidDocTitle, setBidDocTitle]             = useState('');
  const [uploadingBidDoc, setUploadingBidDoc]     = useState(false);
  const [bidDocs, setBidDocs]                     = useState<Record<string, BidDoc[]>>({});
  const [showBidUploadModal, setShowBidUploadModal] = useState(false);
  const bidDocFileRef = useRef<HTMLInputElement>(null);

  // Edit / Delete for generated (T&C) documents
  const [editingDoc, setEditingDoc] = useState<BidDoc | null>(null);
  const [docToDelete, setDocToDelete] = useState<BidDoc | null>(null);
  const [iframeReady, setIframeReady] = useState(false);
  const [docPageCount, setDocPageCount] = useState(0);
  const [savingEdit, setSavingEdit] = useState(false);
  const [fontFamily, setFontFamily] = useState('Arial');
  const [fontSize, setFontSize] = useState('12');
  const [textColor, setTextColor] = useState('#000000');
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const insertImgRef = useRef<HTMLInputElement>(null);

  async function fetchBidDocs(bidId: string) {
    try {
      const res = await axios.get(`/api/bids/${bidId}/documents`);
      setBidDocs(prev => ({ ...prev, [bidId]: res.data }));
    } catch { }
  }

  // Unread chat messages per bid (badge on the bid card and the Chat button). Refreshed every 20 s and after the chat closes.
  async function loadUnread() {
    try { const r = await axios.get('/api/bids/chat-unread'); setUnread(r.data.counts || {}); } catch { /* badge is optional */ }
  }
  useEffect(() => {
    loadUnread();
    const t = setInterval(() => { if (!document.hidden) loadUnread(); }, 20000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => { if (!chatOpen) loadUnread(); }, [chatOpen]);

  // Everything of this bid in one ZIP, with a CHECKLIST.txt of what is still missing.
  async function downloadPackage(bid: SavedBid) {
    setBuildingPkg(true);
    try {
      const res = await axios.get(`/api/bids/${bid.id}/package`, { responseType: 'blob' });
      const missing = Number(res.headers['x-missing-count'] || 0);
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url; a.download = `${(bid.gemOrderId || bid.title).replace(/[^\w.-]+/g, '_')}_submission_package.zip`;
      document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
      if (missing > 0) toast(`Package downloaded. ${missing} compulsory document(s) are still missing: see CHECKLIST.txt inside.`, { icon: '⚠️', duration: 7000 });
      else toast.success('Package downloaded');
    } catch { toast.error('Could not build the package'); }
    finally { setBuildingPkg(false); }
  }

  // A "tagged you" notification links here as /bid-docs?bid=<id>: open that bid straight away.
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get('bid');
    if (!id || bidDocTarget) return;
    const b = savedBids.find(x => x.id === id);
    if (b) { setBidDocTarget(b); fetchBidDocs(b.id); if (new URLSearchParams(window.location.search).get('chat')) setChatOpen(true); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savedBids]);

  // Refetch the currently open bid's documents whenever a new one is generated elsewhere
  useEffect(() => {
    if (bidDocTarget) fetchBidDocs(bidDocTarget.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [docsRefreshTrigger]);

  // Adds picked / dropped files (single, several, or a ZIP) after checking the limits set in Settings.
  async function addFiles(list: FileList | File[] | null) {
    const picked = Array.from(list || []);
    if (!picked.length) return;
    // A ZIP is opened here: every file inside becomes its own document.
    const incoming = await expandZips(picked);
    const hadZip = picked.some(f => /\.zip$/i.test(f.name));
    const maxBytes = uploadSettings.maxFileMb * 1024 * 1024;
    const ok: File[] = [];
    for (const f of incoming) {
      if (f.size > maxBytes) toast.error(`"${f.name}" is larger than ${uploadSettings.maxFileMb} MB`);
      else ok.push(f);
    }
    setBidDocFiles(prev => {
      const merged = [...prev, ...ok.filter(f => !prev.some(p => p.name === f.name && p.size === f.size))];
      // The per-upload file limit does not apply to what came out of a ZIP: nothing from it is dropped.
      if (!hadZip && merged.length > uploadSettings.maxFilesPerUpload) {
        toast.error(`You can upload at most ${uploadSettings.maxFilesPerUpload} files at once`);
        return merged.slice(0, uploadSettings.maxFilesPerUpload);
      }
      return merged;
    });
  }

  async function handleBidDocUpload(): Promise<boolean> {
    if (!bidDocTarget) return false;
    if (bidDocFiles.length === 0) { toast.error('Please select at least one file'); return false; }
    // One file: the title box is the document name. Several files: each file keeps its own name.
    if (bidDocFiles.length === 1 && !bidDocTitle.trim()) { toast.error('Please enter a document title'); return false; }

    setUploadingBidDoc(true);
    let done = 0;
    const failed: string[] = [];
    let lastError = '';
    const createdIds: string[] = [];
    for (const f of bidDocFiles) {
      try {
        const fd = new FormData();
        fd.append('title', bidDocFiles.length === 1 ? bidDocTitle.trim() : f.name.replace(/\.[^.]+$/, ''));
        fd.append('documentNumber', `BID-${Date.now()}-${done + failed.length}`);
        fd.append('bidDocumentId', bidDocTarget.id);
        fd.append('file', f);
        fd.append('uploadedBy', state.currentUser?.fullName || 'system');
        const up = await axios.post('/api/documents', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
        notifyDriveWarning(up.data);
        if (alsoAddTo.length && up.data?.id) createdIds.push(up.data.id);
        done++;
      } catch (e) {
        failed.push(f.name);
        lastError = axios.isAxiosError(e) ? (e.response?.data?.detail || e.response?.data?.error || e.message) : '';
      }
    }
    if (createdIds.length) {
      let shared = 0;
      for (const id of createdIds) {
        try { await axios.post(`/api/documents/${id}/share`, { bidIds: [bidDocTarget.id, ...alsoAddTo] }); shared++; }
        catch (e) { toast.error(axios.isAxiosError(e) ? (e.response?.data?.error || 'Could not add to the other bids') : 'Could not add to the other bids'); break; }
      }
      if (shared) toast.success(`Also added to ${alsoAddTo.length} other bid${alsoAddTo.length > 1 ? 's' : ''}`);
    }
    setUploadingBidDoc(false);
    if (done) {
      toast.success(`${done} file${done > 1 ? 's' : ''} uploaded`);
      await fetchBidDocs(bidDocTarget.id);
    }
    if (failed.length) {
      toast.error(`Upload failed for ${failed.join(', ')}${lastError ? `: ${lastError}` : ''}`);
      setBidDocFiles(bidDocFiles.filter(f => failed.includes(f.name)));
      return false;
    }
    setBidDocFiles([]);
    setAlsoAddTo([]);
    setBidDocTitle('');
    if (bidDocFileRef.current) bidDocFileRef.current.value = '';
    return true;
  }

  const filteredBids = savedBids.filter(bid => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return bid.title.toLowerCase().includes(q) || (bid.gemOrderId ?? '').toLowerCase().includes(q)
      || (bid.department ?? '').toLowerCase().includes(q) || (bid.uploadedBy ?? '').toLowerCase().includes(q)
      || (bid.fileName ?? '').toLowerCase().includes(q);
  });

  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(12);
  useEffect(() => { setCurrentPage(1); }, [searchQuery, pageSize]);
  const paginatedBids = filteredBids.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  function isGenerated(doc: BidDoc) {
    return !!doc.fileName?.startsWith('generated_');
  }

  function fileUrl(doc: BidDoc) {
    return doc.filePath || `/uploads/${doc.fileName}`;
  }

  function formatSize(bytes: number | null) {
    if (!bytes) return '';
    return bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(1)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  }

  async function handleDeleteDoc() {
    if (!docToDelete || !bidDocTarget) return;
    try {
      await axios.delete(`/api/documents/${docToDelete.id}`);
      toast.success('Document deleted');
      await fetchBidDocs(bidDocTarget.id);
    } catch {
      toast.error('Failed to delete document');
    } finally {
      setDocToDelete(null);
    }
  }

  /* ---- WYSIWYG editor helpers (for generated T&C documents) ---- */
  function getIDoc() {
    return iframeRef.current?.contentDocument ?? null;
  }

  function execCmd(cmd: string, value?: string) {
    const doc = getIDoc();
    if (!doc) return;
    doc.execCommand(cmd, false, value);
    iframeRef.current?.contentWindow?.focus();
  }

  function applyFontFamily(family: string) {
    setFontFamily(family);
    execCmd('fontName', family);
  }

  function applyFontSize(pt: string) {
    setFontSize(pt);
    const doc = getIDoc();
    if (!doc) return;
    const sel = doc.getSelection();
    if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return;
    try {
      const range = sel.getRangeAt(0);
      const frag = range.extractContents();
      const span = doc.createElement('span');
      span.style.fontSize = pt + 'pt';
      span.appendChild(frag);
      range.insertNode(span);
      const nr = doc.createRange();
      nr.selectNodeContents(span);
      sel.removeAllRanges();
      sel.addRange(nr);
    } catch {
      execCmd('fontSize', '3');
    }
  }

  function applyColor(color: string) {
    setTextColor(color);
    execCmd('foreColor', color);
  }

  function insertImage(file: File) {
    const reader = new FileReader();
    reader.onload = (e) => {
      const dataUrl = e.target?.result as string;
      const doc = getIDoc();
      if (!doc) return;
      doc.execCommand('insertImage', false, dataUrl);
    };
    reader.readAsDataURL(file);
  }

  function handleIframeLoad() {
    const doc = getIDoc();
    if (!doc) return;
    doc.designMode = 'on';
    setIframeReady(true);

    // The document's own pagination script splits content into .a4pg pages on its window
    // 'load' event, which can still be finishing (large content / images) right as this
    // iframe's load fires -- so poll briefly instead of counting only once immediately.
    let attempts = 0;
    const countPages = () => {
      const count = doc.querySelectorAll('.a4pg').length;
      setDocPageCount(count);
      attempts++;
      if (count <= 1 && attempts < 10) setTimeout(countPages, 200);
    };
    countPages();
  }

  function openEditor(doc: BidDoc) {
    setIframeReady(false);
    setDocPageCount(0);
    setEditingDoc(doc);
  }

  function closeEditor() {
    setEditingDoc(null);
    setIframeReady(false);
  }

  async function saveEdited() {
    const doc = getIDoc();
    if (!doc || !editingDoc) return;
    setSavingEdit(true);
    try {
      const scripts = doc.querySelectorAll('script');
      scripts.forEach(s => s.remove());
      const srcEl = doc.getElementById('src');
      if (srcEl) srcEl.remove();
      const hdrTpl = doc.getElementById('hdr-tpl');
      if (hdrTpl) hdrTpl.remove();
      const ftrL = doc.getElementById('ftr-l');
      if (ftrL) ftrL.remove();
      const ftrR = doc.getElementById('ftr-r');
      if (ftrR) ftrR.remove();

      const html = '<!DOCTYPE html>\n' + doc.documentElement.outerHTML;
      await axios.put('/api/documents/file', {
        fileName: editingDoc.fileName,
        content: html,
      });
      toast.success('Document saved successfully');
    } catch {
      toast.error('Failed to save document');
    } finally {
      setSavingEdit(false);
    }
  }

  return (
    <div className="space-y-5">

      {/* LEVEL 1 — Bid Cards Grid */}
      {!bidDocTarget && (
        <>
          <div className="flex items-center justify-between">
            <div>
              <h2 className={`text-2xl font-bold ${textPrimary}`}>Bid Submission Files</h2>
              <p className={`text-sm ${textSecondary}`}>Generated T&amp;C documents and uploaded files, organised per bid</p>
            </div>
          </div>

          {!loadingBids && savedBids.length > 0 && (
            <div className="relative max-w-md">
              <Search size={16} className={`absolute left-3.5 top-1/2 -translate-y-1/2 ${textSecondary}`} />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Search bids by title, GEM order ID, department or assigned person..."
                className={`w-full pl-10 pr-9 py-2.5 rounded-xl border text-sm outline-none transition ${
                  darkMode ? 'bg-gray-800 border-gray-700 text-gray-100 placeholder-gray-500 focus:border-emerald-500' : 'bg-white border-gray-200 text-gray-900 placeholder-gray-400 focus:border-emerald-400'
                }`}
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className={`absolute right-3 top-1/2 -translate-y-1/2 p-0.5 rounded-md ${darkMode ? 'text-gray-500 hover:text-gray-300' : 'text-gray-400 hover:text-gray-600'}`}
                >
                  <X size={14} />
                </button>
              )}
            </div>
          )}

          {loadingBids ? (
            <div className="flex items-center justify-center py-16 gap-3">
              <Loader2 size={22} className="animate-spin text-blue-500" />
              <span className={`text-sm ${textSecondary}`}>Loading bids...</span>
            </div>
          ) : savedBids.length === 0 ? (
            <div className={`${cardBg} rounded-2xl border p-12 text-center`}>
              <Paperclip size={48} className={`mx-auto mb-3 ${darkMode ? 'text-gray-600' : 'text-gray-300'}`} />
              <p className={`text-lg font-medium ${textPrimary}`}>No saved bids found</p>
              <p className={`text-sm mt-1 ${textSecondary}`}>Analyse a bid PDF from the AI Analyser tab and save it first</p>
            </div>
          ) : filteredBids.length === 0 ? (
            <div className={`${cardBg} rounded-2xl border p-12 text-center`}>
              <Search size={48} className={`mx-auto mb-3 ${darkMode ? 'text-gray-600' : 'text-gray-300'}`} />
              <p className={`text-lg font-medium ${textPrimary}`}>No bids match your search</p>
              <p className={`text-sm mt-1 ${textSecondary}`}>Try a different title or GEM order ID</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {paginatedBids.map(bid => {
                const docCount = bidDocs[bid.id]?.length ?? null;
                return (
                  <div
                    key={bid.id}
                    onClick={() => { setBidDocTarget(bid); setBidDocTitle(''); setBidDocFiles([]); fetchBidDocs(bid.id); }}
                    className={`${cardBg} rounded-2xl border p-5 cursor-pointer hover:shadow-xl hover:-translate-y-0.5 transition-all group`}
                  >
                    <div className="flex items-start gap-3">
                      <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center text-white font-bold text-base flex-shrink-0 shadow-lg shadow-emerald-500/20">
                        <Paperclip size={20} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <h4 className={`font-bold text-sm leading-snug ${textPrimary} group-hover:text-emerald-500 transition truncate`} title={bid.title}>
                          {bid.title}
                        </h4>
                        {bid.gemOrderId && (
                          <p className={`text-xs font-mono mt-0.5 text-blue-500`}>{bid.gemOrderId}</p>
                        )}
                      </div>
                      {(unread[bid.id] || 0) > 0 && (
                        <span title="Unread chat messages" className="flex-shrink-0 flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-500 text-white text-[10px] font-bold">
                          <MessagesSquare size={10} /> {unread[bid.id]}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-4 mt-4">
                      <div className={`flex items-center gap-1.5 text-xs ${textSecondary}`}>
                        <FileText size={13} className="text-emerald-500" />
                        <span className="font-semibold">{docCount ?? '—'}</span> docs
                      </div>
                      <div className={`flex items-center gap-1.5 text-xs ${textSecondary}`}>
                        <Hash size={12} />
                        {formatDate(bid.createdOn)}
                      </div>
                    </div>

                    <div className={`flex items-center justify-end mt-4 pt-3 border-t ${darkMode ? 'border-gray-700' : 'border-gray-100'}`}>
                      <span className={`flex items-center gap-1 text-xs font-semibold text-emerald-500 opacity-0 group-hover:opacity-100 transition`}>
                        Open <Download size={12} className="rotate-180" />
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          {filteredBids.length > 0 && (
            <div className={`${cardBg} rounded-2xl border`}>
              <Pagination
                currentPage={currentPage}
                setCurrentPage={setCurrentPage}
                pageSize={pageSize}
                setPageSize={setPageSize}
                totalItems={filteredBids.length}
                darkMode={darkMode}
                itemLabel="bids"
                pageSizeOptions={[12, 24, 48, 96]}
              />
            </div>
          )}
        </>
      )}

      {/* LEVEL 2 — Selected Bid ke Documents */}
      {bidDocTarget && (
        <>
          {/* Header */}
          <div className={`${cardBg} rounded-2xl border px-5 py-4 flex items-center gap-3 flex-wrap`}>
            <button
              onClick={() => { setBidDocTarget(null); setChatOpen(false); setBidDocFiles([]); setBidDocTitle(''); }}
              className={`p-2 rounded-xl transition ${darkMode ? 'hover:bg-gray-700 text-gray-400' : 'hover:bg-gray-100 text-gray-500'}`}
            >
              <ChevronLeft size={18} />
            </button>
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center flex-shrink-0">
              <Paperclip size={16} className="text-white" />
            </div>
            <div className="flex-1 min-w-0">
              <h3 className={`font-bold text-base truncate ${textPrimary}`}>{bidDocTarget.title}</h3>
              {bidDocTarget.gemOrderId && <p className="text-xs font-mono text-blue-500">{bidDocTarget.gemOrderId}</p>}
            </div>
            <span className={`text-xs px-3 py-1 rounded-full font-semibold ${darkMode ? 'bg-gray-700 text-gray-300' : 'bg-gray-100 text-gray-600'}`}>
              {bidDocs[bidDocTarget.id]?.length ?? 0} docs
            </span>
            <button
              onClick={() => setChatOpen(true)}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition whitespace-nowrap ${darkMode ? 'bg-emerald-900/40 text-emerald-300 hover:bg-emerald-900/60' : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'}`}
            >
              <MessagesSquare size={15} /> Chat
              {(unread[bidDocTarget.id] || 0) > 0 && <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center">{unread[bidDocTarget.id]}</span>}
            </button>
            {hasPerm(state, 'download') && (
              <button
                onClick={() => downloadPackage(bidDocTarget)} disabled={buildingPkg}
                title="All documents of this bid in one ZIP, with a checklist of what is missing"
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition whitespace-nowrap disabled:opacity-50 ${darkMode ? 'bg-gray-700 text-gray-200 hover:bg-gray-600' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}
              >
                {buildingPkg ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />} Package (ZIP)
              </button>
            )}
            {!lock.locked && <button
              onClick={() => openGenerateDocFromSavedBid(bidDocTarget)}
              className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-blue-600 to-indigo-600 hover:shadow-lg hover:shadow-blue-500/25 text-white rounded-xl text-sm font-semibold transition whitespace-nowrap"
            >
              <Sparkles size={15} /> Generate T&amp;C Document
            </button>}
            {!lock.locked && <button
              onClick={() => { setBidDocTitle(''); setBidDocFiles([]); setShowBidUploadModal(true); }}
              className="flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-sm font-semibold transition shadow-lg shadow-emerald-500/20 whitespace-nowrap"
            >
              <UploadCloud size={15} /> Upload Document
            </button>}
          </div>

          {lock.locked && (
            <div className={`rounded-2xl border px-4 py-3 flex items-start gap-3 ${darkMode ? 'bg-amber-900/20 border-amber-800/40 text-amber-300' : 'bg-amber-50 border-amber-200 text-amber-800'}`}>
              <Lock size={16} className="mt-0.5 flex-shrink-0" />
              <p className="text-sm"><b>View only.</b> This bid closes on {lock.endsAt?.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}. Uploads and changes stop {lock.days} day(s) before the closing date, so you can only open and download the documents now.</p>
            </div>
          )}

          <RequiredDocsChecklist
            detailsText={bidDocTarget.parameters?.find(p => /^document details$/i.test(p.parameterName))?.parameterValue}
            uploaded={(bidDocs[bidDocTarget.id] || []).filter(d => !isGenerated(d)).map(d => ({ id: d.id, title: d.title, fileName: d.fileName }))}
            darkMode={darkMode}
            onUpload={lock.locked ? undefined : name => { setBidDocTitle(name); setBidDocFiles([]); setShowBidUploadModal(true); }}
          />

          {/* Uploaded / Generated docs list */}
          <div className={`${cardBg} rounded-2xl border p-5`}>
            <h4 className={`font-semibold text-sm mb-4 ${textPrimary}`}>
              Documents
              {bidDocs[bidDocTarget.id]?.length ? (
                <span className="ml-2 px-2 py-0.5 bg-emerald-100 text-emerald-700 rounded-full text-xs font-bold">{bidDocs[bidDocTarget.id].length}</span>
              ) : null}
            </h4>

            {(bidDocs[bidDocTarget.id]?.length ?? 0) > 0 && (
              <div className="relative mb-4">
                <Search size={15} className={`absolute left-3.5 top-1/2 -translate-y-1/2 ${textSecondary}`} />
                <input
                  value={docSearch}
                  onChange={e => setDocSearch(e.target.value)}
                  placeholder="Search documents in this bid by title or file name..."
                  className={`w-full pl-10 pr-9 py-2.5 rounded-xl border text-sm outline-none focus:ring-2 focus:ring-[var(--brand)]/30 ${darkMode ? 'bg-gray-800 border-gray-700 text-white placeholder-gray-500' : 'bg-white border-gray-200 text-gray-900 placeholder-gray-400'}`}
                />
                {docSearch && (
                  <button onClick={() => setDocSearch('')} className={`absolute right-3 top-1/2 -translate-y-1/2 ${textSecondary}`} aria-label="Clear search"><X size={14} /></button>
                )}
              </div>
            )}

            {!bidDocs[bidDocTarget.id] || bidDocs[bidDocTarget.id].length === 0 ? (
              <div className={`rounded-xl border-2 border-dashed p-10 text-center ${darkMode ? 'border-gray-700' : 'border-gray-200'}`}>
                <Paperclip size={32} className={`mx-auto mb-3 ${darkMode ? 'text-gray-600' : 'text-gray-300'}`} />
                <p className={`text-sm font-medium ${textPrimary}`}>No documents yet</p>
                <p className={`text-xs mt-1 ${textSecondary}`}>Generate a T&amp;C document or upload a file against this bid</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {docSearch.trim() && !bidDocs[bidDocTarget.id].some(d => `${d.title || ''} ${d.fileName || ''}`.toLowerCase().includes(docSearch.trim().toLowerCase())) && (
                  <p className={`md:col-span-2 text-sm text-center py-6 ${textSecondary}`}>No documents match &quot;{docSearch}&quot;.</p>
                )}
                {bidDocs[bidDocTarget.id].filter(d => {
                  const q = docSearch.trim().toLowerCase();
                  return !q || (d.title || '').toLowerCase().includes(q) || (d.fileName || '').toLowerCase().includes(q);
                }).map((doc) => {
                  const generated = isGenerated(doc);
                  const isPending = !generated && doc.approvalStatus === 'PENDING';
                  const remaining = isPending && doc.uploadDate ? hoursRemaining(doc.uploadDate) : null;
                  return (
                    <div key={doc.id} className={`flex items-center gap-3 p-4 rounded-xl border transition hover:-translate-y-0.5 hover:shadow-md ${
                      isPending
                        ? (darkMode ? 'bg-amber-500/10 border-amber-500/50' : 'bg-amber-50 border-amber-300')
                        : (darkMode ? 'bg-gray-700/50 border-gray-600' : 'bg-gray-50 border-gray-200')
                    }`}>
                      <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${
                        generated ? 'bg-gradient-to-br from-violet-500 to-purple-600' : 'bg-gradient-to-br from-blue-500 to-indigo-600'
                      }`}>
                        <FileText size={18} className="text-white" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className={`text-sm font-semibold truncate ${textPrimary}`}>{doc.title}</p>
                        <p className={`text-xs mt-0.5 ${textSecondary} truncate`}>
                          {generated ? 'AI-generated T&C' : doc.fileName}
                          {doc.fileSize ? ` · ${formatSize(doc.fileSize)}` : ''}
                          <DriveBadge onDrive={doc.onDrive} className="ml-2" />
                        </p>
                        {doc.firmName ? <p className={`text-xs ${textSecondary}`}>{doc.firmName}</p> : null}
                        {isPending && (
                          <p className={`flex items-center gap-1 text-xs font-semibold mt-1 ${darkMode ? 'text-amber-400' : 'text-amber-600'}`}>
                            <Clock size={11} />
                            Pending approval{remaining !== null && remaining > 0 ? ` — auto-removes in ${Math.max(1, Math.round(remaining))}h` : ' — removing shortly'}
                          </p>
                        )}
                        {!generated && (doc.sharedCount ?? 1) > 1 && (
                          <p className={`flex items-center gap-1 text-xs font-semibold mt-1 ${darkMode ? 'text-sky-400' : 'text-sky-600'}`}>
                            <Share2 size={11} /> Shared in {doc.sharedCount} bids
                          </p>
                        )}
                        {!generated && doc.approvalStatus === 'APPROVED' && (
                          <p className={`flex items-center gap-1 text-xs font-semibold mt-1 ${darkMode ? 'text-emerald-400' : 'text-emerald-600'}`}>
                            <ShieldCheck size={11} /> Approved
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 flex-shrink-0">
                        {generated ? (
                          <>
                            {hasPerm(state, 'view') && <button onClick={() => previewFile(fileUrl(doc), doc.fileName || 'doc.html').catch(e => toast.error(e instanceof Error ? e.message : 'Preview failed'))} title="Preview"
                              className={`p-2 rounded-xl transition ${darkMode ? 'bg-gray-600 hover:bg-gray-500 text-white' : 'bg-white hover:bg-blue-50 text-blue-600 border border-gray-200'}`}>
                              <Eye size={15} />
                            </button>}
                            {hasPerm(state, 'edit') && !lock.locked && <button onClick={() => openEditor(doc)} title="Edit"
                              className={`p-2 rounded-xl transition ${darkMode ? 'bg-gray-600 hover:bg-gray-500 text-white' : 'bg-white hover:bg-blue-50 text-blue-600 border border-gray-200'}`}>
                              <Edit3 size={15} />
                            </button>}
                            {hasPerm(state, 'delete') && !lock.locked && <button onClick={() => setDocToDelete(doc)} title="Delete"
                              className={`p-2 rounded-xl transition ${darkMode ? 'bg-gray-600 hover:bg-red-600 text-white' : 'bg-white hover:bg-red-50 text-red-500 border border-gray-200'}`}>
                              <Trash2 size={15} />
                            </button>}
                          </>
                        ) : doc.filePath ? (
                          <>
                            {hasPerm(state, 'view') && <button onClick={() => previewFile(fileUrl(doc), doc.fileName).catch(e => toast.error(e instanceof Error ? e.message : 'Preview failed'))}
                              disabled={!canPreview(doc.fileName || doc.filePath)} title={canPreview(doc.fileName || doc.filePath) ? 'Preview' : 'Preview not available for this file type - use Download'}
                              className={`p-2 rounded-xl transition disabled:opacity-40 disabled:cursor-not-allowed ${darkMode ? 'bg-gray-600 hover:bg-gray-500 text-white' : 'bg-white hover:bg-blue-50 text-blue-600 border border-gray-200'}`}>
                              <Eye size={15} />
                            </button>}
                            {hasPerm(state, 'download') && <button onClick={() => downloadFile(fileUrl(doc), doc.fileName || 'download').catch(() => toast.error('Download failed'))} title="Download"
                              className={`p-2 rounded-xl transition ${darkMode ? 'bg-gray-600 hover:bg-gray-500 text-white' : 'bg-white hover:bg-emerald-50 text-emerald-600 border border-gray-200'}`}>
                              <Download size={15} />
                            </button>}
                            {hasPerm(state, 'upload') && !lock.locked && savedBids.length > 1 && <button onClick={() => setShareDoc({ doc, mode: 'share' })} title="Use this file in other bids / remove it from some"
                              className={`p-2 rounded-xl transition ${darkMode ? 'bg-gray-600 hover:bg-gray-500 text-white' : 'bg-white hover:bg-sky-50 text-sky-600 border border-gray-200'}`}>
                              <Share2 size={15} />
                            </button>}
                            {hasPerm(state, 'edit') && !lock.locked && savedBids.length > 1 && <button onClick={() => setShareDoc({ doc, mode: 'move' })} title="Move to another bid"
                              className={`p-2 rounded-xl transition ${darkMode ? 'bg-gray-600 hover:bg-gray-500 text-white' : 'bg-white hover:bg-amber-50 text-amber-600 border border-gray-200'}`}>
                              <ArrowRightLeft size={15} />
                            </button>}
                            {hasPerm(state, 'delete') && !lock.locked && <button onClick={() => setDocToDelete(doc)} title="Delete from this bid"
                              className={`p-2 rounded-xl transition ${darkMode ? 'bg-gray-600 hover:bg-red-600 text-white' : 'bg-white hover:bg-red-50 text-red-500 border border-gray-200'}`}>
                              <Trash2 size={15} />
                            </button>}
                          </>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {shareDoc && (
            <BidDocShareModal
              mode={shareDoc.mode}
              docId={shareDoc.doc.id}
              docTitle={shareDoc.doc.title}
              currentBidId={bidDocTarget.id}
              bids={savedBids}
              darkMode={darkMode}
              onClose={() => setShareDoc(null)}
              onDone={() => { setShareDoc(null); fetchBidDocs(bidDocTarget.id); }}
            />
          )}

          {/* Upload Modal */}
          {showBidUploadModal && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4" onClick={() => !uploadingBidDoc && setShowBidUploadModal(false)}>
              <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" />
              <div
                onClick={e => e.stopPropagation()}
                className={`relative w-full max-w-lg rounded-2xl shadow-2xl border p-6 space-y-5 ${darkMode ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-200'}`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center">
                      <UploadCloud size={17} className="text-white" />
                    </div>
                    <div>
                      <h4 className={`font-bold text-base ${textPrimary}`}>Upload Files</h4>
                      <p className={`text-xs ${textSecondary} truncate max-w-[240px]`}>{bidDocTarget.title}</p>
                    </div>
                  </div>
                  <button
                    onClick={() => !uploadingBidDoc && setShowBidUploadModal(false)}
                    className={`p-2 rounded-xl transition ${darkMode ? 'hover:bg-gray-700 text-gray-400' : 'hover:bg-gray-100 text-gray-500'}`}
                  >
                    <X size={17} />
                  </button>
                </div>

                <div>
                  <label className={`block text-xs font-medium mb-1.5 ${textSecondary}`}>Document Title {bidDocFiles.length > 1 ? '(not needed - each file keeps its own name)' : '*'}</label>
                  <input
                    type="text"
                    value={bidDocTitle}
                    onChange={e => setBidDocTitle(e.target.value)}
                    placeholder="e.g. Purchase Order, Work Order..."
                    className={inputClass}
                  />
                </div>

                <div
                  onClick={() => bidDocFileRef.current?.click()}
                  onDragOver={e => { e.preventDefault(); setDragOver(true); }}
                  onDragLeave={() => setDragOver(false)}
                  onDrop={e => { e.preventDefault(); setDragOver(false); addFiles(e.dataTransfer.files); }}
                  className={`border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition ${
                    dragOver || bidDocFiles.length
                      ? 'border-emerald-400 bg-emerald-50/10'
                      : darkMode ? 'border-gray-600 hover:border-emerald-500 bg-gray-700/20' : 'border-gray-300 hover:border-emerald-400 bg-gray-50'
                  }`}
                >
                  <input type="file" multiple ref={bidDocFileRef} className="hidden"
                    accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.jpg,.jpeg,.png,.zip,.rar,.7z,.gz,.tar,.txt,.csv"
                    onChange={e => { addFiles(e.target.files); e.target.value = ''; }} />
                  <UploadCloud size={28} className={`mx-auto mb-2 ${textSecondary}`} />
                  <p className={`text-sm font-medium ${textPrimary}`}>Choose files or drop them here</p>
                  <p className={`text-xs mt-1 ${textSecondary}`}>Single, multiple, or a ZIP (its files are added one by one) - up to {uploadSettings.maxFileMb} MB each, {uploadSettings.maxFilesPerUpload} files at a time</p>
                </div>

                {bidDocFiles.length > 0 && (
                  <ul className="space-y-1.5 max-h-40 overflow-y-auto">
                    {bidDocFiles.map((f, i) => (
                      <li key={`${f.name}-${i}`} className={`flex items-center gap-2 px-3 py-2 rounded-lg text-xs ${darkMode ? 'bg-gray-700/50' : 'bg-gray-50'}`}>
                        <FileText size={14} className="text-emerald-500 flex-shrink-0" />
                        <span className={`truncate flex-1 font-medium ${textPrimary}`}>{f.name}</span>
                        <span className={textSecondary}>{f.size >= 1048576 ? `${(f.size / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(f.size / 1024))} KB`}</span>
                        <button onClick={() => setBidDocFiles(prev => prev.filter((_, j) => j !== i))} className="text-gray-400 hover:text-red-500"><X size={13} /></button>
                      </li>
                    ))}
                  </ul>
                )}

                {savedBids.length > 1 && (
                  <details className="group">
                    <summary className={`cursor-pointer text-sm font-semibold flex items-center gap-2 ${textPrimary}`}>
                      <Share2 size={14} /> Same files for other bids too? {alsoAddTo.length > 0 && <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-xs">{alsoAddTo.length} selected</span>}
                    </summary>
                    <p className={`text-xs mt-1.5 mb-2 ${textSecondary}`}>Upload once. The files show in every bid you tick here (stored only once).</p>
                    <BidPicker bids={savedBids} selected={alsoAddTo} onChange={setAlsoAddTo} disabledIds={[bidDocTarget.id]} darkMode={darkMode} />
                  </details>
                )}

                <div className="flex items-center gap-3 pt-1">
                  <button
                    onClick={() => !uploadingBidDoc && setShowBidUploadModal(false)}
                    disabled={uploadingBidDoc}
                    className={`flex-1 py-2.5 rounded-xl border text-sm font-semibold transition ${darkMode ? 'border-gray-600 text-gray-300 hover:bg-gray-700' : 'border-gray-300 text-gray-600 hover:bg-gray-50'}`}
                  >
                    Cancel
                  </button>
                  <button
                    onClick={async () => {
                      const ok = await handleBidDocUpload();
                      if (ok) setShowBidUploadModal(false);
                    }}
                    disabled={uploadingBidDoc}
                    className="flex-1 flex items-center justify-center gap-2 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white rounded-xl text-sm font-semibold transition shadow-lg shadow-emerald-500/20"
                  >
                    {uploadingBidDoc ? <Loader2 size={15} className="animate-spin" /> : <UploadCloud size={15} />}
                    {uploadingBidDoc ? 'Uploading...' : 'Upload'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ============ WYSIWYG EDITOR MODAL (generated T&C docs) ============ */}
          {editingDoc && (
            <div className="fixed inset-0 z-50 flex flex-col bg-gray-900">
              <div className="flex items-center gap-1 px-3 py-2 bg-gray-800 border-b border-gray-700 flex-wrap flex-shrink-0">
                <select
                  value={fontFamily}
                  onChange={e => applyFontFamily(e.target.value)}
                  className="text-xs bg-gray-700 text-white border border-gray-600 rounded px-2 py-1.5 h-8 outline-none hover:bg-gray-600"
                  title="Font Family"
                >
                  {FONT_FAMILIES.map(f => (
                    <option key={f} value={f} style={{ fontFamily: f }}>{f}</option>
                  ))}
                </select>

                <select
                  value={fontSize}
                  onChange={e => applyFontSize(e.target.value)}
                  className="text-xs bg-gray-700 text-white border border-gray-600 rounded px-2 py-1.5 h-8 w-16 outline-none hover:bg-gray-600"
                  title="Font Size (pt)"
                >
                  {FONT_SIZES.map(s => (
                    <option key={s} value={String(s)}>{s}</option>
                  ))}
                </select>

                <div className="w-px h-6 bg-gray-600 mx-1" />

                <button onClick={() => execCmd('bold')} className="w-8 h-8 flex items-center justify-center rounded hover:bg-gray-700 text-white" title="Bold"><Bold size={14} /></button>
                <button onClick={() => execCmd('italic')} className="w-8 h-8 flex items-center justify-center rounded hover:bg-gray-700 text-white" title="Italic"><Italic size={14} /></button>
                <button onClick={() => execCmd('underline')} className="w-8 h-8 flex items-center justify-center rounded hover:bg-gray-700 text-white" title="Underline"><Underline size={14} /></button>

                <div className="w-px h-6 bg-gray-600 mx-1" />

                <label className="w-8 h-8 flex items-center justify-center rounded hover:bg-gray-700 cursor-pointer relative" title="Text Color">
                  <Type size={14} className="text-white" />
                  <div className="absolute bottom-0.5 left-1 right-1 h-1 rounded-sm" style={{ backgroundColor: textColor }} />
                  <input type="color" value={textColor} onChange={e => applyColor(e.target.value)} className="absolute inset-0 opacity-0 cursor-pointer w-full h-full" />
                </label>

                <div className="w-px h-6 bg-gray-600 mx-1" />

                <button onClick={() => execCmd('justifyLeft')} className="w-8 h-8 flex items-center justify-center rounded hover:bg-gray-700 text-gray-300" title="Align Left"><AlignLeft size={14} /></button>
                <button onClick={() => execCmd('justifyCenter')} className="w-8 h-8 flex items-center justify-center rounded hover:bg-gray-700 text-gray-300" title="Align Center"><AlignCenter size={14} /></button>
                <button onClick={() => execCmd('justifyRight')} className="w-8 h-8 flex items-center justify-center rounded hover:bg-gray-700 text-gray-300" title="Align Right"><AlignRight size={14} /></button>
                <button onClick={() => execCmd('justifyFull')} className="w-8 h-8 flex items-center justify-center rounded hover:bg-gray-700 text-gray-300" title="Justify"><AlignJustify size={14} /></button>

                <div className="w-px h-6 bg-gray-600 mx-1" />

                <button onClick={() => execCmd('undo')} className="w-8 h-8 flex items-center justify-center rounded hover:bg-gray-700 text-gray-300" title="Undo"><Undo2 size={14} /></button>
                <button onClick={() => execCmd('redo')} className="w-8 h-8 flex items-center justify-center rounded hover:bg-gray-700 text-gray-300" title="Redo"><Redo2 size={14} /></button>

                <div className="w-px h-6 bg-gray-600 mx-1" />

                <label className="flex items-center gap-1.5 px-3 h-8 rounded hover:bg-gray-700 text-gray-300 text-xs font-medium cursor-pointer" title="Insert image">
                  <ImagePlus size={14} /> Image
                  <input ref={insertImgRef} type="file" accept="image/*" className="hidden"
                    onChange={e => { const f = e.target.files?.[0]; if (f) insertImage(f); e.target.value = ''; }} />
                </label>

                <div className="ml-auto flex items-center gap-2">
                  <button
                    onClick={saveEdited}
                    disabled={savingEdit || !iframeReady}
                    className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-semibold bg-green-600 hover:bg-green-700 text-white transition disabled:opacity-50"
                  >
                    {savingEdit ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />}
                    {savingEdit ? 'Saving...' : 'Save'}
                  </button>

                  <a href={fileUrl(editingDoc)} download={editingDoc.fileName || undefined}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-gray-700 hover:bg-gray-600 text-white transition" title="Download as HTML">
                    <Download size={13} /> HTML
                  </a>

                  <a href={fileUrl(editingDoc)} download={editingDoc.fileName?.replace('.html', '.doc')}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-700 hover:bg-blue-600 text-white transition" title="Download as Word">
                    <FileText size={13} /> Word
                  </a>

                  <button onClick={() => iframeRef.current?.contentWindow?.print()}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-violet-700 hover:bg-violet-600 text-white transition">
                    Print / PDF
                  </button>

                  <button onClick={closeEditor}
                    className="w-8 h-8 flex items-center justify-center rounded-lg bg-gray-700 hover:bg-red-700 text-gray-300 hover:text-white transition" title="Close editor">
                    <X size={15} />
                  </button>
                </div>
              </div>

              <div className="px-4 py-1.5 bg-gray-900 border-b border-gray-700 flex items-center justify-between flex-shrink-0">
                <span className="text-xs text-gray-500">
                  Click any text in the document to edit it. Select text, then use toolbar to change font, size, or color.
                  {iframeReady && docPageCount > 1 && <span className="text-blue-400"> — {docPageCount} pages, scroll down to see all of them.</span>}
                </span>
                <span className="text-xs text-gray-600">{editingDoc.title}</span>
              </div>

              {!iframeReady && (
                <div className="flex-1 flex items-center justify-center">
                  <Loader2 size={32} className="animate-spin text-blue-400" />
                </div>
              )}
              <iframe
                ref={iframeRef}
                src={fileUrl(editingDoc)}
                title={editingDoc.title}
                onLoad={handleIframeLoad}
                className={`flex-1 w-full bg-gray-200 ${iframeReady ? '' : 'hidden'}`}
              />
            </div>
          )}

          {/* Delete confirm */}
          <ConfirmModal
            isOpen={!!docToDelete}
            onClose={() => setDocToDelete(null)}
            onConfirm={handleDeleteDoc}
            title="Delete Document"
            message={(docToDelete?.sharedCount ?? 1) > 1 ? `"${docToDelete?.title}" will be removed from this bid only. It stays in the other ${(docToDelete?.sharedCount ?? 1) - 1} bid(s). Continue?` : 'This document will be permanently deleted. Continue?'}
          />

          {chatOpen && (
            <BidChat key={bidDocTarget.id} bidId={bidDocTarget.id} bidLabel={bidDocTarget.gemOrderId || bidDocTarget.title}
              docs={(bidDocs[bidDocTarget.id] || []).map(d => ({ id: d.id, title: d.title }))}
              darkMode={darkMode} meId={state.currentUser?.id || ''} isAdmin={state.currentUser?.roleId === 'ADMIN'} onClose={() => setChatOpen(false)} />
          )}
        </>
      )}
    </div>
  );
}
