'use client'

import { useEffect, useRef, useState } from 'react';
import axios from 'axios';
import {
  Link2, Plus, Trash2, Pencil, Loader2, ExternalLink, Tag, Check, Filter, X, Download,
  FileSpreadsheet, Upload,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { useApp } from '../../store/AppContext';
import toast from 'react-hot-toast';
import Modal from '../UI/Modal';
import ConfirmModal from '../UI/ConfirmModal';
import Pagination from '../UI/Pagination';
import { State } from 'country-state-city';

const indianStates = State.getStatesOfCountry('IN');

interface CategoryOption {
  code: string;
  value: string;
}

interface FirmOption {
  id: string;
  name: string;
}

interface DirectLinkEntry {
  id: string;
  entryDate: string;
  productName: string;
  link: string | null;
  catalogId: string | null;
  itemCategoryCode: string | null;
  maxAvailableQty: number | null;
  minConsigneeQty: number | null;
  mrp: number | null;
  offerPrice: number | null;
  firm: string | null;
  firmId: string | null;
  sellerLocation: string | null;
  taggedLocations: string | null;
  client: string | null;
  clientCode: string | null;
  cartingStatus: number | boolean | null;
  cartingDate: string | null;
  orderStatus: string | null;
  createdBy: string | null;
  createdOn: string;
}

const todayStr = () => new Date().toISOString().slice(0, 10);

const emptyForm = {
  entryDate: todayStr(),
  productName: '',
  link: '',
  catalogId: '',
  itemCategoryCode: '',
  maxAvailableQty: '',
  minConsigneeQty: '',
  mrp: '',
  offerPrice: '',
  firmId: '',
  sellerLocation: '',
  taggedLocations: [] as string[],
  clientCode: '',
  cartingStatus: false,
  cartingDate: todayStr(),
  orderStatus: 'PENDING',
};

function formatDate(iso: string) {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

function formatMoney(v: number | null) {
  if (v === null || v === undefined) return '--';
  return `₹${Number(v).toLocaleString('en-IN')}`;
}

function parseTaggedLocations(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export default function DirectLinkManagement() {
  const { state } = useApp();
  const { darkMode } = state;

  const [entries, setEntries] = useState<DirectLinkEntry[]>([]);
  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [clients, setClients] = useState<CategoryOption[]>([]);
  const [locations, setLocations] = useState<CategoryOption[]>([]);
  const [loading, setLoading] = useState(true);

  const firms: FirmOption[] = state.firms.map(f => ({ id: f.id, name: f.name }));

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState({ ...emptyForm });
  const [saving, setSaving] = useState(false);
  const [updatingInlineId, setUpdatingInlineId] = useState<string | null>(null);

  const [showNewCategory, setShowNewCategory] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [savingCategory, setSavingCategory] = useState(false);

  const [showNewClient, setShowNewClient] = useState(false);
  const [newClientName, setNewClientName] = useState('');
  const [savingClient, setSavingClient] = useState(false);

  const [locationTextInput, setLocationTextInput] = useState('');
  const [addingLocationInline, setAddingLocationInline] = useState(false);
  const [locationToDelete, setLocationToDelete] = useState<CategoryOption | null>(null);

  const [entryToDelete, setEntryToDelete] = useState<DirectLinkEntry | null>(null);

  const [filterCategory, setFilterCategory] = useState('');
  const [filterClient, setFilterClient] = useState('');
  const [filterLocation, setFilterLocation] = useState('');
  const [filterDateFrom, setFilterDateFrom] = useState('');
  const [filterDateTo, setFilterDateTo] = useState('');
  const [showExportModal, setShowExportModal] = useState(false);
  const [exportScope, setExportScope] = useState<'all' | 'client'>('all');
  const [exportClientCode, setExportClientCode] = useState('');

  const [showImportModal, setShowImportModal] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importing, setImporting] = useState(false);
  const [importResults, setImportResults] = useState<{ row: number; product: string; ok: boolean; msg: string }[]>([]);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const cardBg = darkMode ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-200';
  const textPrimary = darkMode ? 'text-white' : 'text-gray-900';
  const textSecondary = darkMode ? 'text-gray-400' : 'text-gray-500';
  const inputClass = `w-full px-3 py-2.5 rounded-xl border text-sm outline-none transition ${
    darkMode ? 'bg-gray-700 border-gray-600 text-white placeholder-gray-500 focus:border-blue-500' : 'bg-white border-gray-300 text-gray-900 placeholder-gray-400 focus:border-blue-500'
  }`;
  const labelClass = `block text-xs font-semibold mb-1.5 ${darkMode ? 'text-gray-300' : 'text-gray-700'}`;

  useEffect(() => { fetchEntries(); fetchCategories(); fetchClients(); fetchLocations(); }, []);

  // Background auto-refresh every 5s so an entry added/edited by another user shows up
  // here without a manual reload -- silent (isPoll) so it never flashes the loading state.
  useEffect(() => {
    const id = setInterval(() => fetchEntries(true), 5000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => { setCurrentPage(1); }, [filterCategory, filterClient, filterLocation, filterDateFrom, filterDateTo, pageSize]);

  async function fetchEntries(isPoll = false) {
    if (!isPoll) setLoading(true);
    try {
      const res = await axios.get('/api/direct-links');
      setEntries(res.data);
    } catch {
      if (!isPoll) toast.error('Failed to load entries');
    } finally {
      if (!isPoll) setLoading(false);
    }
  }

  async function fetchCategories() {
    try {
      const res = await axios.get('/api/master');
      const group = res.data.find((g: { code: string }) => g.code === 'ITEM_CATEGORY');
      const opts = (group?.masterData || []).map((m: { code: string; value: string }) => ({ code: m.code, value: m.value }));
      setCategories(opts);
    } catch {
      toast.error('Failed to load categories');
    }
  }

  async function fetchClients() {
    try {
      const res = await axios.get('/api/master');
      const group = res.data.find((g: { code: string }) => g.code === 'CLIENT');
      const opts = (group?.masterData || []).map((m: { code: string; value: string }) => ({ code: m.code, value: m.value }));
      setClients(opts);
    } catch {
      toast.error('Failed to load clients');
    }
  }

  async function fetchLocations() {
    try {
      const res = await axios.get('/api/master');
      const group = res.data.find((g: { code: string }) => g.code === 'LOCATION');
      const opts = (group?.masterData || []).map((m: { code: string; value: string }) => ({ code: m.code, value: m.value }));
      setLocations(opts);
    } catch {
      toast.error('Failed to load locations');
    }
  }

  function openCreate() {
    setEditingId(null);
    setForm({ ...emptyForm });
    setShowForm(true);
  }

  function openEdit(entry: DirectLinkEntry) {
    setEditingId(entry.id);
    setForm({
      entryDate: entry.entryDate ? entry.entryDate.slice(0, 10) : todayStr(),
      productName: entry.productName || '',
      link: entry.link || '',
      catalogId: entry.catalogId || '',
      itemCategoryCode: entry.itemCategoryCode || '',
      maxAvailableQty: entry.maxAvailableQty?.toString() || '',
      minConsigneeQty: entry.minConsigneeQty?.toString() || '',
      mrp: entry.mrp?.toString() || '',
      offerPrice: entry.offerPrice?.toString() || '',
      firmId: entry.firmId || '',
      sellerLocation: entry.sellerLocation || '',
      taggedLocations: parseTaggedLocations(entry.taggedLocations),
      clientCode: entry.clientCode || '',
      cartingStatus: !!entry.cartingStatus,
      cartingDate: entry.cartingDate ? entry.cartingDate.slice(0, 10) : todayStr(),
      orderStatus: entry.orderStatus || 'PENDING',
    });
    setShowForm(true);
  }

  async function handleSave() {
    if (!form.productName.trim()) { toast.error('Product name is required'); return; }
    setSaving(true);
    try {
      // If a firm/client isn't selected in the dropdown, fall back to whatever text was
      // already on the entry (older entries have free-text firm/client with no id/code) --
      // otherwise saving any unrelated field would silently blank these out.
      const originalEntry = editingId ? entries.find(e => e.id === editingId) : null;
      const payload = {
        entryDate: form.entryDate,
        productName: form.productName.trim(),
        link: form.link.trim(),
        catalogId: form.catalogId.trim(),
        itemCategoryCode: form.itemCategoryCode || null,
        maxAvailableQty: form.maxAvailableQty ? parseInt(form.maxAvailableQty, 10) : null,
        minConsigneeQty: form.minConsigneeQty ? parseInt(form.minConsigneeQty, 10) : null,
        mrp: form.mrp ? parseFloat(form.mrp) : null,
        offerPrice: form.offerPrice ? parseFloat(form.offerPrice) : null,
        firm: form.firmId ? (firms.find(f => f.id === form.firmId)?.name || '') : (originalEntry?.firm || ''),
        firmId: form.firmId || null,
        sellerLocation: form.sellerLocation.trim(),
        taggedLocations: form.taggedLocations,
        client: form.clientCode ? (clients.find(c => c.code === form.clientCode)?.value || '') : (originalEntry?.client || ''),
        clientCode: form.clientCode || null,
        cartingStatus: form.cartingStatus,
        cartingDate: form.cartingDate,
        orderStatus: form.orderStatus,
        createdBy: state.currentUser?.fullName || state.currentUser?.username || 'System',
      };

      if (editingId) {
        await axios.put(`/api/direct-links/${editingId}`, payload);
        toast.success('Entry updated');
      } else {
        await axios.post('/api/direct-links', payload);
        toast.success('Entry created');
      }
      setShowForm(false);
      fetchEntries();
    } catch (e) {
      toast.error(axios.isAxiosError(e) && e.response?.data?.error ? e.response.data.error : 'Failed to save entry');
    } finally {
      setSaving(false);
    }
  }

  async function updateInlineField(entry: DirectLinkEntry, changes: Partial<Pick<DirectLinkEntry, 'cartingStatus' | 'cartingDate' | 'orderStatus'>>) {
    setUpdatingInlineId(entry.id);
    const updated = { ...entry, ...changes };
    try {
      const payload = {
        entryDate: updated.entryDate ? updated.entryDate.slice(0, 10) : todayStr(),
        productName: updated.productName,
        link: updated.link || '',
        catalogId: updated.catalogId || '',
        itemCategoryCode: updated.itemCategoryCode,
        maxAvailableQty: updated.maxAvailableQty,
        minConsigneeQty: updated.minConsigneeQty,
        mrp: updated.mrp,
        offerPrice: updated.offerPrice,
        firm: updated.firm || '',
        firmId: updated.firmId,
        sellerLocation: updated.sellerLocation || '',
        taggedLocations: parseTaggedLocations(updated.taggedLocations),
        client: updated.client || '',
        clientCode: updated.clientCode,
        cartingStatus: !!updated.cartingStatus,
        cartingDate: updated.cartingDate ? updated.cartingDate.slice(0, 10) : todayStr(),
        orderStatus: updated.orderStatus || 'PENDING',
      };
      await axios.put(`/api/direct-links/${entry.id}`, payload);
      setEntries(prev => prev.map(e => e.id === entry.id ? { ...e, ...changes } : e));
    } catch {
      toast.error('Failed to update entry');
    } finally {
      setUpdatingInlineId(null);
    }
  }

  async function handleDelete() {
    if (!entryToDelete) return;
    try {
      await axios.delete(`/api/direct-links/${entryToDelete.id}`);
      toast.success('Entry deleted');
      setEntries(prev => prev.filter(e => e.id !== entryToDelete.id));
    } catch {
      toast.error('Failed to delete entry');
    } finally {
      setEntryToDelete(null);
    }
  }

  async function handleAddCategory() {
    if (!newCategoryName.trim()) { toast.error('Enter a category name'); return; }
    setSavingCategory(true);
    try {
      const code = newCategoryName.trim().toUpperCase().replace(/\s+/g, '_');
      await axios.post('/api/master/ITEM_CATEGORY', { code, value: newCategoryName.trim() });
      toast.success('Category added');
      setNewCategoryName('');
      setShowNewCategory(false);
      await fetchCategories();
      setForm(f => ({ ...f, itemCategoryCode: code }));
    } catch {
      toast.error('Failed to add category (it may already exist)');
    } finally {
      setSavingCategory(false);
    }
  }

  async function handleAddClient() {
    if (!newClientName.trim()) { toast.error('Enter a client name'); return; }
    setSavingClient(true);
    try {
      const code = newClientName.trim().toUpperCase().replace(/\s+/g, '_');
      await axios.post('/api/master/CLIENT', { code, value: newClientName.trim() });
      toast.success('Client added');
      setNewClientName('');
      setShowNewClient(false);
      await fetchClients();
      setForm(f => ({ ...f, clientCode: code }));
    } catch {
      toast.error('Failed to add client (it may already exist)');
    } finally {
      setSavingClient(false);
    }
  }

  // Adds a location by its display name -- if it already exists in the LOCATION master,
  // just selects it; otherwise creates it first (same as the "+Add" modal) then selects it.
  // Used by both the inline "write" input and the "select state" dropdown.
  async function quickAddLocation(name: string) {
    const trimmed = name.trim();
    if (!trimmed) return;
    const existing = locations.find(l => l.value.toLowerCase() === trimmed.toLowerCase());
    if (existing) {
      setForm(f => f.taggedLocations.includes(existing.code) ? f : { ...f, taggedLocations: [...f.taggedLocations, existing.code] });
      return;
    }
    setAddingLocationInline(true);
    try {
      const code = trimmed.toUpperCase().replace(/\s+/g, '_');
      await axios.post('/api/master/LOCATION', { code, value: trimmed });
      await fetchLocations();
      setForm(f => ({ ...f, taggedLocations: [...f.taggedLocations, code] }));
    } catch {
      toast.error('Failed to add location (it may already exist)');
    } finally {
      setAddingLocationInline(false);
    }
  }

  function toggleTaggedLocation(code: string) {
    setForm(f => ({
      ...f,
      taggedLocations: f.taggedLocations.includes(code)
        ? f.taggedLocations.filter(c => c !== code)
        : [...f.taggedLocations, code],
    }));
  }

  // Deletes a location everywhere (not just untagging it from the entry being edited) --
  // confirmed first since it's easy to reach for while actually just meaning "remove this tag
  // from my entry" and accidentally wipe the location out of every other entry too.
  async function confirmDeleteLocation() {
    if (!locationToDelete) return;
    const code = locationToDelete.code;
    try {
      await axios.delete(`/api/master/LOCATION/${code}`);
      setLocations(prev => prev.filter(l => l.code !== code));
      setForm(f => ({ ...f, taggedLocations: f.taggedLocations.filter(c => c !== code) }));
      toast.success('Location removed');
    } catch {
      toast.error('Failed to remove location');
    } finally {
      setLocationToDelete(null);
    }
  }

  const categoryName = (code: string | null) => categories.find(c => c.code === code)?.value || '--';
  const clientName = (code: string | null) => clients.find(c => c.code === code)?.value || '--';
  const firmName = (id: string | null) => firms.find(f => f.id === id)?.name || '--';

  const filteredEntries = entries.filter(entry => {
    if (filterCategory && entry.itemCategoryCode !== filterCategory) return false;
    if (filterClient && entry.clientCode !== filterClient) return false;
    if (filterLocation && !parseTaggedLocations(entry.taggedLocations).includes(filterLocation)) return false;
    if (filterDateFrom && entry.entryDate.slice(0, 10) < filterDateFrom) return false;
    if (filterDateTo && entry.entryDate.slice(0, 10) > filterDateTo) return false;
    return true;
  });

  const paginatedEntries = filteredEntries.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  function buildExportRows(rowsIn: DirectLinkEntry[]) {
    return rowsIn.map(entry => ({
      'Entry Date': entry.entryDate ? entry.entryDate.slice(0, 10) : '',
      'Product Name': entry.productName,
      'Link': entry.link || '',
      'Catalog ID': entry.catalogId || '',
      'Category': categories.find(c => c.code === entry.itemCategoryCode)?.value || '',
      'Max Available Qty': entry.maxAvailableQty ?? '',
      'Min Consignee Qty': entry.minConsigneeQty ?? '',
      'MRP': entry.mrp ?? '',
      'Offer Price': entry.offerPrice ?? '',
      'Firm': entry.firm || '',
      'Seller Location': entry.sellerLocation || '',
      'Tagged Locations': parseTaggedLocations(entry.taggedLocations)
        .map(code => locations.find(l => l.code === code)?.value || code)
        .join(', '),
      'Client': entry.client || '',
      'Carting Status': entry.cartingStatus ? 'Yes' : 'No',
      'Carting Date': entry.cartingDate ? entry.cartingDate.slice(0, 10) : '',
      'Order Status': entry.orderStatus || '',
      'Created By': entry.createdBy || '',
    }));
  }

  // Opens the "download all or a specific client" choice instead of exporting straight
  // away -- exporting used to silently follow whatever the client filter happened to be
  // left on, which was easy to get wrong (export "all" while a stale client filter was
  // still active, or forget to filter and get everyone's data mixed together).
  function openExportModal() {
    if (filteredEntries.length === 0) { toast.error('No entries to export'); return; }
    setExportScope('all');
    setExportClientCode(filterClient || '');
    setShowExportModal(true);
  }

  function runExport() {
    let rowsToExport: DirectLinkEntry[];
    let filenameSuffix: string;

    if (exportScope === 'client') {
      if (!exportClientCode) { toast.error('Please select a client'); return; }
      rowsToExport = entries.filter(e => e.clientCode === exportClientCode);
      if (rowsToExport.length === 0) { toast.error('No entries found for this client'); return; }
      const name = clientName(exportClientCode).replace(/[^\w.\- ]/g, '_');
      filenameSuffix = `-${name}`;
    } else {
      rowsToExport = filteredEntries;
      filenameSuffix = '';
    }

    const worksheet = XLSX.utils.json_to_sheet(buildExportRows(rowsToExport));
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Direct Link');
    XLSX.writeFile(workbook, `direct-link-entries${filenameSuffix}-${todayStr()}.xlsx`);
    setShowExportModal(false);
  }

  // The template's headers match buildExportRows exactly (minus "Created By", which is set
  // automatically) so a round-tripped export can be re-imported without editing column names.
  function downloadImportTemplate() {
    const sampleRow = {
      'Entry Date': todayStr(),
      'Product Name': 'Office Chair',
      'Link': 'https://example.com/product',
      'Catalog ID': 'CAT-12345',
      'Category': 'Furniture',
      'Max Available Qty': 100,
      'Min Consignee Qty': 1,
      'MRP': 5000,
      'Offer Price': 4200,
      'Firm': firms[0]?.name || '',
      'Seller Location': 'Mumbai',
      'Tagged Locations': 'Maharashtra, Gujarat',
      'Client': 'ABC Corp',
      'Carting Status': 'No',
      'Carting Date': todayStr(),
      'Order Status': 'PENDING',
    };
    const worksheet = XLSX.utils.json_to_sheet([sampleRow]);
    worksheet['!cols'] = Object.keys(sampleRow).map(k => ({ wch: Math.max(k.length, 16) }));
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Direct Link');
    XLSX.writeFile(workbook, 'direct-link-import-template.xlsx');
  }

  function openImportModal() {
    setImportFile(null);
    setImportResults([]);
    if (importInputRef.current) importInputRef.current.value = '';
    setShowImportModal(true);
  }

  // Category/Client/Tagged-Location cells are free text -- matched case-insensitively against
  // the existing master list, or created on the fly (same as the "+Add" buttons in the form)
  // when a row names one that doesn't exist yet. Cached locally per import run so the same new
  // name across several rows only gets created once instead of racing duplicate creates.
  //
  // The create endpoint is an upsert BY CODE (see sp_masterdata_upsert) -- if the sanitized
  // code we generate happens to collide with a different existing name (e.g. "ABC Corp." and
  // "ABC Corp" both sanitize to "ABC_CORP"), posting it would silently rename that unrelated
  // entry instead of failing. So on a create failure we fetch whatever now owns that code and
  // only reuse it if it's genuinely the same name; otherwise we disambiguate and retry, and if
  // that can't be resolved at all we throw (the caller reports it as a failed row) rather than
  // silently pretending it worked.
  async function resolveMasterCode(
    group: 'ITEM_CATEGORY' | 'CLIENT' | 'LOCATION',
    name: string,
    cache: Map<string, string>
  ): Promise<string | null> {
    const trimmed = name.trim();
    if (!trimmed) return null;
    const existing = cache.get(trimmed.toLowerCase());
    if (existing) return existing;

    let code = trimmed.toUpperCase().replace(/\s+/g, '_').replace(/[^A-Z0-9_]/g, '') || `X${Date.now()}`;
    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        await axios.post(`/api/master/${group}`, { code, value: trimmed });
        cache.set(trimmed.toLowerCase(), code);
        return code;
      } catch {
        // Creation failed -- find out whether it's because this exact name already exists
        // under this code (safe to reuse) or a different name owns it (a real collision).
        try {
          const res = await axios.get(`/api/master/${code}`);
          const existingValue = String(res.data?.value ?? '').trim().toLowerCase();
          if (existingValue === trimmed.toLowerCase()) {
            cache.set(trimmed.toLowerCase(), code);
            return code;
          }
        } catch {
          // Couldn't even confirm what's there -- fall through to retry with a different code
          // rather than guessing.
        }
        code = `${code}_${attempt + 2}`;
      }
    }
    throw new Error(`Could not create "${trimmed}" -- try adding it manually first`);
  }

  function cellToDateStr(v: unknown): string {
    if (v instanceof Date) return v.toISOString().slice(0, 10);
    return String(v ?? '').trim();
  }

  async function runImport() {
    if (!importFile) { toast.error('Choose an Excel file first'); return; }
    setImporting(true);
    setImportResults([]);
    try {
      const buffer = await importFile.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: 'array', cellDates: true });
      const sheet = workbook.Sheets[workbook.SheetNames[0]];
      const rows: Record<string, unknown>[] = XLSX.utils.sheet_to_json(sheet, { defval: '' });
      if (rows.length === 0) { toast.error('No rows found in this file'); setImporting(false); return; }

      const categoryCache = new Map(categories.map(c => [c.value.toLowerCase(), c.code]));
      const clientCache = new Map(clients.map(c => [c.value.toLowerCase(), c.code]));
      const locationCache = new Map(locations.map(l => [l.value.toLowerCase(), l.code]));

      const results: { row: number; product: string; ok: boolean; msg: string }[] = [];
      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        const get = (key: string) => String(r[key] ?? '').trim();
        const rowNum = i + 2; // header is row 1
        const productName = get('Product Name');
        if (!productName) {
          results.push({ row: rowNum, product: '(blank)', ok: false, msg: 'Product Name is required' });
          setImportResults([...results]);
          continue;
        }
        try {
          const categoryNameVal = get('Category');
          const itemCategoryCode = categoryNameVal ? await resolveMasterCode('ITEM_CATEGORY', categoryNameVal, categoryCache) : null;

          const clientNameVal = get('Client');
          const clientCode = clientNameVal ? await resolveMasterCode('CLIENT', clientNameVal, clientCache) : null;

          const taggedNames = get('Tagged Locations').split(',').map(s => s.trim()).filter(Boolean);
          const taggedLocations: string[] = [];
          for (const name of taggedNames) {
            const code = await resolveMasterCode('LOCATION', name, locationCache);
            if (code) taggedLocations.push(code);
          }

          const firmNameVal = get('Firm');
          const matchedFirm = firmNameVal ? firms.find(f => f.name.toLowerCase() === firmNameVal.toLowerCase()) : null;
          const cartingStatusVal = get('Carting Status').toLowerCase();

          const payload = {
            entryDate: cellToDateStr(r['Entry Date']) || todayStr(),
            productName,
            link: get('Link'),
            catalogId: get('Catalog ID'),
            itemCategoryCode,
            maxAvailableQty: get('Max Available Qty') ? parseInt(get('Max Available Qty'), 10) : null,
            minConsigneeQty: get('Min Consignee Qty') ? parseInt(get('Min Consignee Qty'), 10) : null,
            mrp: get('MRP') ? parseFloat(get('MRP')) : null,
            offerPrice: get('Offer Price') ? parseFloat(get('Offer Price')) : null,
            firm: matchedFirm ? matchedFirm.name : firmNameVal,
            firmId: matchedFirm ? matchedFirm.id : null,
            sellerLocation: get('Seller Location'),
            taggedLocations,
            client: clientNameVal,
            clientCode,
            cartingStatus: cartingStatusVal === 'yes' || cartingStatusVal === 'true' || cartingStatusVal === '1',
            cartingDate: cellToDateStr(r['Carting Date']) || todayStr(),
            orderStatus: get('Order Status') || 'PENDING',
            createdBy: state.currentUser?.fullName || state.currentUser?.username || 'System',
          };

          await axios.post('/api/direct-links', payload);
          results.push({ row: rowNum, product: productName, ok: true, msg: 'Imported' });
        } catch (e) {
          const msg = axios.isAxiosError(e) && e.response?.data?.error
            ? e.response.data.error
            : (e instanceof Error ? e.message : 'Import failed');
          results.push({ row: rowNum, product: productName, ok: false, msg });
        }
        setImportResults([...results]);
      }

      await Promise.all([fetchCategories(), fetchClients(), fetchLocations()]);
      await fetchEntries();

      const failed = results.filter(r => !r.ok).length;
      if (failed === 0) toast.success(`${rows.length} entries imported`);
      else toast.error(`${failed} of ${rows.length} rows failed -- see details below`);
    } catch {
      toast.error('Failed to read the Excel file');
    } finally {
      setImporting(false);
    }
  }

  const hasActiveFilters = !!(filterCategory || filterClient || filterLocation || filterDateFrom || filterDateTo);
  function clearFilters() {
    setFilterCategory('');
    setFilterClient('');
    setFilterLocation('');
    setFilterDateFrom('');
    setFilterDateTo('');
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h2 className={`text-2xl font-bold ${textPrimary} flex items-center gap-2.5`}>
            Direct Link
            <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${darkMode ? 'bg-blue-900/40 text-blue-400' : 'bg-blue-50 text-blue-600'}`}>
              {filteredEntries.length} {hasActiveFilters ? `of ${entries.length}` : ''}
            </span>
          </h2>
          <p className={`text-sm ${textSecondary}`}>Track product listings with pricing and availability</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={downloadImportTemplate}
            title="Download an Excel template with the expected columns"
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium border transition ${
              darkMode ? 'border-gray-600 text-gray-300 hover:bg-gray-700' : 'border-gray-200 text-gray-600 hover:bg-gray-50'
            }`}
          >
            <FileSpreadsheet size={17} /> Template
          </button>
          <button
            onClick={openImportModal}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium border transition ${
              darkMode ? 'border-gray-600 text-gray-300 hover:bg-gray-700' : 'border-gray-200 text-gray-600 hover:bg-gray-50'
            }`}
          >
            <Upload size={17} /> Import from Excel
          </button>
          <button
            onClick={openExportModal}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium border transition ${
              darkMode ? 'border-gray-600 text-gray-300 hover:bg-gray-700' : 'border-gray-200 text-gray-600 hover:bg-gray-50'
            }`}
          >
            <Download size={17} /> Export to Excel
          </button>
          <button
            onClick={openCreate}
            className="flex items-center gap-2 px-4 py-2.5 bg-gradient-to-r from-blue-600 to-indigo-600 text-white rounded-xl text-sm font-medium hover:shadow-lg hover:shadow-blue-500/25 transition"
          >
            <Plus size={17} /> New Entry
          </button>
        </div>
      </div>

      {!loading && entries.length > 0 && (
        <div className={`${cardBg} rounded-2xl border p-4 flex flex-wrap items-end gap-3`}>
          <div className="flex items-center gap-1.5 pb-2.5 text-sm font-semibold flex-shrink-0">
            <Filter size={15} className={textSecondary} />
            <span className={textPrimary}>Filters</span>
          </div>
          <div className="min-w-[160px]">
            <label className={labelClass}>Category</label>
            <select value={filterCategory} onChange={e => setFilterCategory(e.target.value)} className={inputClass}>
              <option value="">All categories</option>
              {categories.map(c => <option key={c.code} value={c.code}>{c.value}</option>)}
            </select>
          </div>
          <div className="min-w-[160px]">
            <label className={labelClass}>Client</label>
            <select value={filterClient} onChange={e => setFilterClient(e.target.value)} className={inputClass}>
              <option value="">All clients</option>
              {clients.map(c => <option key={c.code} value={c.code}>{c.value}</option>)}
            </select>
          </div>
          <div className="min-w-[160px]">
            <label className={labelClass}>Location</label>
            <select value={filterLocation} onChange={e => setFilterLocation(e.target.value)} className={inputClass}>
              <option value="">All locations</option>
              {locations.map(l => <option key={l.code} value={l.code}>{l.value}</option>)}
            </select>
          </div>
          <div className="min-w-[150px]">
            <label className={labelClass}>From Date</label>
            <input type="date" value={filterDateFrom} onChange={e => setFilterDateFrom(e.target.value)} className={inputClass} />
          </div>
          <div className="min-w-[150px]">
            <label className={labelClass}>To Date</label>
            <input type="date" value={filterDateTo} onChange={e => setFilterDateTo(e.target.value)} className={inputClass} />
          </div>
          {hasActiveFilters && (
            <button onClick={clearFilters}
              className={`flex items-center gap-1.5 px-3 py-2.5 rounded-xl text-xs font-semibold border transition flex-shrink-0 ${darkMode ? 'border-gray-600 text-gray-300 hover:bg-gray-700' : 'border-gray-200 text-gray-600 hover:bg-gray-50'}`}>
              <X size={14} /> Clear
            </button>
          )}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-16 gap-3">
          <Loader2 size={22} className="animate-spin text-blue-500" />
          <span className={`text-sm ${textSecondary}`}>Loading entries...</span>
        </div>
      ) : entries.length === 0 ? (
        <div className={`${cardBg} rounded-2xl border p-16 text-center`}>
          <Link2 size={52} className={`mx-auto mb-4 ${darkMode ? 'text-gray-600' : 'text-gray-300'}`} />
          <p className={`font-semibold text-base ${textSecondary}`}>No entries yet</p>
          <p className={`text-sm mt-1 ${darkMode ? 'text-gray-600' : 'text-gray-400'}`}>Click &quot;New Entry&quot; to add your first direct link</p>
        </div>
      ) : filteredEntries.length === 0 ? (
        <div className={`${cardBg} rounded-2xl border p-16 text-center`}>
          <Filter size={52} className={`mx-auto mb-4 ${darkMode ? 'text-gray-600' : 'text-gray-300'}`} />
          <p className={`font-semibold text-base ${textSecondary}`}>No entries match these filters</p>
          <button onClick={clearFilters} className="text-sm text-blue-500 hover:text-blue-600 mt-1">Clear filters</button>
        </div>
      ) : (
        <div className={`${cardBg} rounded-2xl border overflow-x-auto`}>
          <table className="w-full text-sm">
            <thead>
              <tr className={darkMode ? 'bg-gray-900/50' : 'bg-gray-100'}>
                {['#', 'Date', 'Product', 'Catalog ID', 'Category', 'Firm', 'Client', 'Seller Location', 'Tagged Locations', 'MRP', 'Offer Price', 'Max Qty', 'Min Qty', 'Carting', 'Carting Date', 'Order Status', ''].map(h => (
                  <th key={h} className={`text-left px-4 py-3 text-xs font-bold uppercase tracking-wide ${textSecondary}`}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {paginatedEntries.map((entry, idx) => (
                <tr key={entry.id} className={`h-14 border-t ${darkMode ? 'border-gray-700 hover:bg-gray-700/30' : 'border-gray-100 hover:bg-blue-50/40'}`}>
                  <td className={`px-4 py-3 font-medium ${textSecondary}`}>{(currentPage - 1) * pageSize + idx + 1}</td>
                  <td className={`px-4 py-3 whitespace-nowrap ${textSecondary}`}>{formatDate(entry.entryDate)}</td>
                  <td className={`px-4 py-3 font-semibold ${textPrimary}`}>
                    <div className="flex items-center gap-1.5 max-w-[180px]">
                      <span className="truncate" title={entry.productName}>{entry.productName}</span>
                      {entry.link && (
                        <a href={entry.link} target="_blank" rel="noreferrer" className="text-blue-500 hover:text-blue-600 flex-shrink-0">
                          <ExternalLink size={13} />
                        </a>
                      )}
                    </div>
                  </td>
                  <td className={`px-4 py-3 truncate max-w-[120px] ${textSecondary}`} title={entry.catalogId || ''}>{entry.catalogId || '--'}</td>
                  <td className={`px-4 py-3 truncate max-w-[120px] ${textSecondary}`}>{categoryName(entry.itemCategoryCode)}</td>
                  <td className={`px-4 py-3 truncate max-w-[140px] ${textSecondary}`} title={entry.firmId ? firmName(entry.firmId) : (entry.firm || '')}>{entry.firmId ? firmName(entry.firmId) : (entry.firm || '--')}</td>
                  <td className={`px-4 py-3 truncate max-w-[140px] ${textSecondary}`} title={entry.clientCode ? clientName(entry.clientCode) : (entry.client || '')}>{entry.clientCode ? clientName(entry.clientCode) : (entry.client || '--')}</td>
                  <td className={`px-4 py-3 truncate max-w-[140px] ${textSecondary}`} title={entry.sellerLocation || ''}>{entry.sellerLocation || '--'}</td>
                  <td className={`px-4 py-3 ${textSecondary}`}>
                    {parseTaggedLocations(entry.taggedLocations).length === 0 ? '--' : (
                      <div className="flex flex-nowrap gap-1 max-w-[180px] overflow-x-auto">
                        {parseTaggedLocations(entry.taggedLocations).map(code => (
                          <span key={code} className={`px-1.5 py-0.5 rounded-md text-xs flex-shrink-0 whitespace-nowrap ${darkMode ? 'bg-gray-700 text-gray-300' : 'bg-gray-100 text-gray-600'}`}>
                            {locations.find(l => l.code === code)?.value || code}
                          </span>
                        ))}
                      </div>
                    )}
                  </td>
                  <td className={`px-4 py-3 ${textSecondary}`}>{formatMoney(entry.mrp)}</td>
                  <td className="px-4 py-3 font-semibold text-emerald-500">{formatMoney(entry.offerPrice)}</td>
                  <td className={`px-4 py-3 ${textSecondary}`}>{entry.maxAvailableQty ?? '--'}</td>
                  <td className={`px-4 py-3 ${textSecondary}`}>{entry.minConsigneeQty ?? '--'}</td>
                  <td className="px-4 py-3">
                    <button
                      onClick={() => updateInlineField(entry, { cartingStatus: !entry.cartingStatus })}
                      disabled={updatingInlineId === entry.id}
                      title="Click to toggle"
                      className={`px-2 py-0.5 rounded-full text-xs font-semibold transition hover:opacity-75 disabled:opacity-40 ${
                        entry.cartingStatus ? 'bg-emerald-100 text-emerald-700' : (darkMode ? 'bg-gray-700 text-gray-400' : 'bg-gray-100 text-gray-500')
                      }`}
                    >
                      {entry.cartingStatus ? 'Yes' : 'No'}
                    </button>
                  </td>
                  <td className="px-4 py-3">
                    <input
                      type="date"
                      value={entry.cartingDate ? entry.cartingDate.slice(0, 10) : ''}
                      onChange={e => updateInlineField(entry, { cartingDate: e.target.value })}
                      disabled={updatingInlineId === entry.id}
                      className={`px-2 py-1 rounded-lg text-xs border outline-none disabled:opacity-40 ${darkMode ? 'bg-gray-700 border-gray-600 text-gray-300' : 'bg-white border-gray-200 text-gray-600'}`}
                    />
                  </td>
                  <td className="px-4 py-3">
                    <button
                      onClick={() => updateInlineField(entry, { orderStatus: entry.orderStatus === 'RECEIVED' ? 'PENDING' : 'RECEIVED' })}
                      disabled={updatingInlineId === entry.id}
                      title="Click to toggle"
                      className={`px-2 py-0.5 rounded-full text-xs font-semibold transition hover:opacity-75 disabled:opacity-40 ${
                        entry.orderStatus === 'RECEIVED' ? 'bg-blue-100 text-blue-700' : 'bg-amber-100 text-amber-700'
                      }`}
                    >
                      {entry.orderStatus === 'RECEIVED' ? 'Received' : 'Pending'}
                    </button>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1.5">
                      <button onClick={() => openEdit(entry)} title="Edit"
                        className={`p-1.5 rounded-lg transition ${darkMode ? 'hover:bg-gray-600 text-gray-300' : 'hover:bg-gray-100 text-gray-500'}`}>
                        <Pencil size={14} />
                      </button>
                      <button onClick={() => setEntryToDelete(entry)} title="Delete"
                        className={`p-1.5 rounded-lg transition ${darkMode ? 'hover:bg-red-900/30 text-gray-400 hover:text-red-400' : 'hover:bg-red-50 text-gray-400 hover:text-red-500'}`}>
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {filteredEntries.length > 0 && (
        <div className={`${cardBg} rounded-2xl border`}>
          <Pagination
            currentPage={currentPage}
            setCurrentPage={setCurrentPage}
            pageSize={pageSize}
            setPageSize={setPageSize}
            totalItems={filteredEntries.length}
            darkMode={darkMode}
            itemLabel="entries"
          />
        </div>
      )}

      {/* Create / Edit modal */}
      <Modal isOpen={showForm} onClose={() => !saving && setShowForm(false)} title={editingId ? 'Edit Entry' : 'New Direct Link Entry'} size="lg">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className={labelClass}>Date</label>
              <input type="date" value={form.entryDate} onChange={e => setForm(f => ({ ...f, entryDate: e.target.value }))} className={inputClass} />
            </div>
            <div>
              <label className={labelClass}>Product Name *</label>
              <input value={form.productName} onChange={e => setForm(f => ({ ...f, productName: e.target.value }))} placeholder="e.g. Office Chair" className={inputClass} />
            </div>

            <div className="md:col-span-2">
              <label className={labelClass}>Link</label>
              <input value={form.link} onChange={e => setForm(f => ({ ...f, link: e.target.value }))} placeholder="https://..." className={inputClass} />
            </div>

            <div className="md:col-span-2">
              <label className={labelClass}>Catalog ID</label>
              <input value={form.catalogId} onChange={e => setForm(f => ({ ...f, catalogId: e.target.value }))} placeholder="e.g. CAT-12345" className={inputClass} />
            </div>

            <div className="md:col-span-2">
              <label className={labelClass}>Item Category</label>
              <div className="flex items-center gap-2">
                <select value={form.itemCategoryCode} onChange={e => setForm(f => ({ ...f, itemCategoryCode: e.target.value }))} className={inputClass}>
                  <option value="">Select category...</option>
                  {categories.map(c => <option key={c.code} value={c.code}>{c.value}</option>)}
                </select>
                <button
                  onClick={() => setShowNewCategory(true)}
                  title="Add new category"
                  className={`flex-shrink-0 flex items-center gap-1 px-3 py-2.5 rounded-xl text-xs font-semibold border transition ${darkMode ? 'border-gray-600 text-gray-300 hover:bg-gray-700' : 'border-gray-200 text-gray-600 hover:bg-gray-50'}`}
                >
                  <Plus size={14} /> Add
                </button>
              </div>
            </div>

            <div>
              <label className={labelClass}>Maximum Availability Quantity</label>
              <input type="number" value={form.maxAvailableQty} onChange={e => setForm(f => ({ ...f, maxAvailableQty: e.target.value }))} placeholder="0" className={inputClass} />
            </div>
            <div>
              <label className={labelClass}>Minimum Consignee Quantity</label>
              <input type="number" value={form.minConsigneeQty} onChange={e => setForm(f => ({ ...f, minConsigneeQty: e.target.value }))} placeholder="0" className={inputClass} />
            </div>

            <div>
              <label className={labelClass}>MRP</label>
              <input type="number" value={form.mrp} onChange={e => setForm(f => ({ ...f, mrp: e.target.value }))} placeholder="0.00" className={inputClass} />
            </div>
            <div>
              <label className={labelClass}>Offer Price</label>
              <input type="number" value={form.offerPrice} onChange={e => setForm(f => ({ ...f, offerPrice: e.target.value }))} placeholder="0.00" className={inputClass} />
            </div>

            <div>
              <label className={labelClass}>Firm</label>
              <select value={form.firmId} onChange={e => setForm(f => ({ ...f, firmId: e.target.value }))} className={inputClass}>
                <option value="">Select firm...</option>
                {firms.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
              </select>
            </div>
            <div>
              <label className={labelClass}>Seller Location</label>
              <input value={form.sellerLocation} onChange={e => setForm(f => ({ ...f, sellerLocation: e.target.value }))} placeholder="City / State" className={inputClass} />
            </div>

            <div className="md:col-span-2">
              <label className={labelClass}>Tagged Locations <span className={`font-normal ${textSecondary}`}>(which location(s) this link is for)</span></label>

              <div className="flex items-center gap-2 mb-2">
                <input
                  value={locationTextInput}
                  onChange={e => setLocationTextInput(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      quickAddLocation(locationTextInput);
                      setLocationTextInput('');
                    }
                  }}
                  placeholder="Type a location and press Enter..."
                  disabled={addingLocationInline}
                  className={inputClass}
                />
                <select
                  value=""
                  onChange={e => { if (e.target.value) quickAddLocation(e.target.value); }}
                  disabled={addingLocationInline}
                  className={inputClass}
                  style={{ maxWidth: '200px' }}
                >
                  <option value="">Select state...</option>
                  {indianStates.map(s => <option key={s.isoCode} value={s.name}>{s.name}</option>)}
                </select>
              </div>

              <div className={`min-h-[44px] flex flex-wrap items-center gap-2 mb-2 max-h-32 overflow-y-auto p-2 rounded-xl border ${darkMode ? 'border-gray-700' : 'border-gray-100'}`}>
                {addingLocationInline ? (
                  <span className={`flex items-center gap-1.5 text-xs ${textSecondary}`}>
                    <Loader2 size={13} className="animate-spin" /> Adding location...
                  </span>
                ) : locations.length === 0 && form.taggedLocations.length === 0 ? (
                  <span className={`text-xs ${textSecondary}`}>No locations yet — type one above or pick a state to add it.</span>
                ) : (
                  // A code tagged on this entry whose location was deleted from the master list
                  // (e.g. by accident, see the confirm dialog below) still needs to show up here
                  // -- otherwise there'd be no way to see or untag it at all.
                  [
                    ...locations,
                    ...form.taggedLocations
                      .filter(code => !locations.some(l => l.code === code))
                      .map(code => ({ code, value: code })),
                  ].map(l => {
                    const selected = form.taggedLocations.includes(l.code);
                    const isOrphaned = !locations.some(loc => loc.code === l.code);
                    return (
                      <span
                        key={l.code}
                        className={`inline-flex items-center gap-1.5 pl-3 pr-1.5 py-1.5 rounded-full text-xs font-semibold border transition flex-shrink-0 ${
                          selected
                            ? 'bg-blue-600 border-blue-600 text-white'
                            : (darkMode ? 'border-gray-600 text-gray-300' : 'border-gray-200 text-gray-600')
                        }`}
                        title={isOrphaned ? 'This location was removed from the master list -- click to untag it' : undefined}
                      >
                        <button
                          type="button"
                          onClick={() => toggleTaggedLocation(l.code)}
                          className={`flex items-center gap-1 ${!selected && (darkMode ? 'hover:text-white' : 'hover:text-gray-900')}`}
                        >
                          {selected && <Check size={11} className="-mt-0.5" />}
                          {l.value}
                        </button>
                        {!isOrphaned && (
                          <button
                            type="button"
                            onClick={() => setLocationToDelete(l)}
                            title="Delete this location everywhere (not just untag it here)"
                            className={`rounded-full p-0.5 ${selected ? 'hover:bg-blue-700' : (darkMode ? 'hover:bg-gray-700' : 'hover:bg-gray-200')}`}
                          >
                            <X size={11} />
                          </button>
                        )}
                      </span>
                    );
                  })
                )}
              </div>
            </div>

            <div className="md:col-span-2">
              <label className={labelClass}>Client</label>
              <div className="flex items-center gap-2">
                <select value={form.clientCode} onChange={e => setForm(f => ({ ...f, clientCode: e.target.value }))} className={inputClass}>
                  <option value="">Select client...</option>
                  {clients.map(c => <option key={c.code} value={c.code}>{c.value}</option>)}
                </select>
                <button
                  onClick={() => setShowNewClient(true)}
                  title="Add new client"
                  className={`flex-shrink-0 flex items-center gap-1 px-3 py-2.5 rounded-xl text-xs font-semibold border transition ${darkMode ? 'border-gray-600 text-gray-300 hover:bg-gray-700' : 'border-gray-200 text-gray-600 hover:bg-gray-50'}`}
                >
                  <Plus size={14} /> Add
                </button>
              </div>
            </div>
          </div>

        <div className="flex gap-3 mt-6">
          <button onClick={() => setShowForm(false)} disabled={saving}
            className={`flex-1 py-2.5 rounded-xl text-sm font-medium border transition ${darkMode ? 'border-gray-600 text-gray-300 hover:bg-gray-700' : 'border-gray-200 text-gray-600 hover:bg-gray-50'}`}>
            Cancel
          </button>
          <button onClick={handleSave} disabled={saving}
            className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-blue-600 to-indigo-600 hover:shadow-lg transition disabled:opacity-50">
            {saving ? <Loader2 size={15} className="animate-spin" /> : <Plus size={15} />}
            {saving ? 'Saving...' : editingId ? 'Save Changes' : 'Create Entry'}
          </button>
        </div>
      </Modal>

      {/* Quick add-category modal */}
      <Modal isOpen={showNewCategory} onClose={() => !savingCategory && setShowNewCategory(false)} title="New Item Category" size="sm">
        <div className="flex items-center gap-2 mb-4">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center text-white flex-shrink-0">
            <Tag size={18} />
          </div>
          <p className={`text-sm ${textSecondary}`}>Add a new category without leaving the form</p>
        </div>
        <label className={labelClass}>Category Name</label>
        <input
          autoFocus
          value={newCategoryName}
          onChange={e => setNewCategoryName(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && handleAddCategory()}
          placeholder="e.g. Electronics"
          className={`${inputClass} mb-5`}
        />
        <div className="flex gap-3">
          <button onClick={() => setShowNewCategory(false)} disabled={savingCategory}
            className={`flex-1 py-2.5 rounded-xl text-sm font-medium border transition ${darkMode ? 'border-gray-600 text-gray-300 hover:bg-gray-700' : 'border-gray-200 text-gray-600 hover:bg-gray-50'}`}>
            Cancel
          </button>
          <button onClick={handleAddCategory} disabled={savingCategory}
            className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-blue-600 to-indigo-600 hover:shadow-lg transition disabled:opacity-50">
            {savingCategory ? <Loader2 size={15} className="animate-spin" /> : <Plus size={15} />}
            {savingCategory ? 'Adding...' : 'Add Category'}
          </button>
        </div>
      </Modal>

      {/* Quick add-client modal */}
      <Modal isOpen={showNewClient} onClose={() => !savingClient && setShowNewClient(false)} title="New Client" size="sm">
        <div className="flex items-center gap-2 mb-4">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center text-white flex-shrink-0">
            <Tag size={18} />
          </div>
          <p className={`text-sm ${textSecondary}`}>Add a new client without leaving the form</p>
        </div>
        <label className={labelClass}>Client Name</label>
        <input
          autoFocus
          value={newClientName}
          onChange={e => setNewClientName(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && handleAddClient()}
          placeholder="e.g. XYZ Corp"
          className={`${inputClass} mb-5`}
        />
        <div className="flex gap-3">
          <button onClick={() => setShowNewClient(false)} disabled={savingClient}
            className={`flex-1 py-2.5 rounded-xl text-sm font-medium border transition ${darkMode ? 'border-gray-600 text-gray-300 hover:bg-gray-700' : 'border-gray-200 text-gray-600 hover:bg-gray-50'}`}>
            Cancel
          </button>
          <button onClick={handleAddClient} disabled={savingClient}
            className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-blue-600 to-indigo-600 hover:shadow-lg transition disabled:opacity-50">
            {savingClient ? <Loader2 size={15} className="animate-spin" /> : <Plus size={15} />}
            {savingClient ? 'Adding...' : 'Add Client'}
          </button>
        </div>
      </Modal>

      <Modal isOpen={showExportModal} onClose={() => setShowExportModal(false)} title="Export to Excel" size="sm">
        <div className="space-y-4">
          <div className="space-y-2">
            <label className={`flex items-center gap-3 p-3 rounded-xl border cursor-pointer transition ${
              exportScope === 'all'
                ? (darkMode ? 'border-blue-600 bg-blue-900/20' : 'border-blue-400 bg-blue-50')
                : (darkMode ? 'border-gray-700' : 'border-gray-200')
            }`}>
              <input type="radio" name="exportScope" checked={exportScope === 'all'} onChange={() => setExportScope('all')} className="accent-blue-600" />
              <div>
                <p className={`text-sm font-medium ${textPrimary}`}>All Entries</p>
                <p className={`text-xs ${textSecondary}`}>
                  {hasActiveFilters ? `The ${filteredEntries.length} entries matching your current filters` : `All ${entries.length} entries`}
                </p>
              </div>
            </label>
            <label className={`flex items-center gap-3 p-3 rounded-xl border cursor-pointer transition ${
              exportScope === 'client'
                ? (darkMode ? 'border-blue-600 bg-blue-900/20' : 'border-blue-400 bg-blue-50')
                : (darkMode ? 'border-gray-700' : 'border-gray-200')
            }`}>
              <input type="radio" name="exportScope" checked={exportScope === 'client'} onChange={() => setExportScope('client')} className="accent-blue-600" />
              <div>
                <p className={`text-sm font-medium ${textPrimary}`}>Specific Client</p>
                <p className={`text-xs ${textSecondary}`}>Every entry for one client, regardless of other filters</p>
              </div>
            </label>
          </div>

          {exportScope === 'client' && (
            <div>
              <label className={labelClass}>Client</label>
              <select value={exportClientCode} onChange={e => setExportClientCode(e.target.value)} className={inputClass}>
                <option value="">Select client...</option>
                {clients.map(c => <option key={c.code} value={c.code}>{c.value}</option>)}
              </select>
            </div>
          )}

          <div className="flex gap-3 pt-1">
            <button onClick={() => setShowExportModal(false)}
              className={`flex-1 py-2.5 rounded-xl text-sm font-medium border transition ${darkMode ? 'border-gray-600 text-gray-300 hover:bg-gray-700' : 'border-gray-200 text-gray-600 hover:bg-gray-50'}`}>
              Cancel
            </button>
            <button onClick={runExport}
              className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-blue-600 to-indigo-600 hover:shadow-lg transition">
              <Download size={15} /> Export
            </button>
          </div>
        </div>
      </Modal>

      <Modal isOpen={showImportModal} onClose={() => { if (!importing) setShowImportModal(false); }} title="Import from Excel" size="sm">
        <div className="space-y-4">
          <p className={`text-xs ${textSecondary}`}>
            Use the <button onClick={downloadImportTemplate} className="underline font-medium">Template</button> to see the expected columns.
            Category, Client and Tagged Locations are matched by name -- a name that doesn&apos;t exist yet is created automatically, same as the &quot;+ Add&quot; buttons in the form.
          </p>
          <div>
            <label className={labelClass}>Excel File</label>
            <input
              ref={importInputRef}
              type="file"
              accept=".xlsx,.xls"
              onChange={e => setImportFile(e.target.files?.[0] || null)}
              className={`${inputClass} py-2`}
            />
          </div>

          {importResults.length > 0 && (
            <ul className={`text-xs space-y-1 max-h-52 overflow-y-auto rounded-lg p-2 ${darkMode ? 'bg-gray-900/40' : 'bg-gray-50'}`}>
              {importResults.map((r, i) => (
                <li key={i} className={r.ok ? (darkMode ? 'text-emerald-400' : 'text-emerald-600') : (darkMode ? 'text-red-400' : 'text-red-600')}>
                  {r.ok ? '✓' : '✗'} Row {r.row} -- {r.product}: {r.msg}
                </li>
              ))}
            </ul>
          )}

          <div className="flex gap-3 pt-1">
            <button onClick={() => setShowImportModal(false)} disabled={importing}
              className={`flex-1 py-2.5 rounded-xl text-sm font-medium border transition disabled:opacity-40 ${darkMode ? 'border-gray-600 text-gray-300 hover:bg-gray-700' : 'border-gray-200 text-gray-600 hover:bg-gray-50'}`}>
              {importResults.length > 0 ? 'Close' : 'Cancel'}
            </button>
            <button onClick={runImport} disabled={!importFile || importing}
              className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-blue-600 to-indigo-600 hover:shadow-lg transition disabled:opacity-50">
              {importing ? <Loader2 size={15} className="animate-spin" /> : <Upload size={15} />}
              {importing ? 'Importing...' : 'Import'}
            </button>
          </div>
        </div>
      </Modal>

      <ConfirmModal
        isOpen={!!entryToDelete}
        onClose={() => setEntryToDelete(null)}
        onConfirm={handleDelete}
        title="Delete Entry"
        message={`Delete "${entryToDelete?.productName}"? This cannot be undone.`}
        isDanger
      />

      <ConfirmModal
        isOpen={!!locationToDelete}
        onClose={() => setLocationToDelete(null)}
        onConfirm={confirmDeleteLocation}
        title="Delete Location"
        message={`Delete "${locationToDelete?.value}" everywhere? This removes it from every entry that has it tagged, not just this one -- to just untag it from this entry, click the location itself instead of the X.`}
        isDanger
      />
    </div>
  );
}
