import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Profile, Product, LineItem, Invoice, Customer, RxRecord, EyeRx } from '../types';
import InvoicePreview from './InvoicePreview';
import ConfirmModal from './ConfirmModal';
import { db } from '../db';
import { calcTotals } from '../utils/calculations';
import { Plus, Printer, Download, FileText, Image as ImageIcon, RotateCcw, Save, X, Search, AlertTriangle, UserCheck, User, UserPlus } from 'lucide-react';
import CustomerModal from './CustomerModal';

interface InvoiceEditorProps {
  profile: Profile;
  catalog: Product[];
  onSaveProfile: (updated: Profile) => void;
  onUpdateCatalog: (newCatalog: Product[]) => void;
  showToast: (msg: string, type?: 'success' | 'error') => void;
  pendingCatalogAdd: Product | null;
  clearPendingCatalogAdd: () => void;
}

function todayDate() {
  const d = new Date();
  return `${String(d.getDate()).padStart(2, '0')}-${String(d.getMonth() + 1).padStart(2, '0')}-${d.getFullYear()}`;
}

export default function InvoiceEditor({
  profile,
  catalog,
  onSaveProfile,
  onUpdateCatalog,
  showToast,
  pendingCatalogAdd,
  clearPendingCatalogAdd,
}: InvoiceEditorProps) {
  // Generate invoice number format
  const makeInvoiceNo = (prof: Profile) => {
    const p = prof.invoicePrefix || '';
    const c = prof.invoiceCounter || 1;
    if (prof.invoiceFormat === 'YEAR_COUNTER') {
      return `${new Date().getFullYear()}/${String(c).padStart(4, '0')}`;
    }
    return `${p}${c}`;
  };

  const createInitialState = (prof: Profile) => ({
    customerName: '',
    mobile: '',
    customerGst: '',
    date: todayDate(),
    invoiceNo: makeInvoiceNo(prof),
    items: [
      {
        id: Math.random().toString(36).substring(2, 9),
        hsn: '',
        description: '',
        qty: 1,
        netRate: '',
        gstPct: prof.gstRate,
        unit: 'PCS',
        isRecurring: false,
        durationDays: 30,
        reminderDays: 7,
      },
    ] as LineItem[],
    customerAddress: '',
    placeOfSupply: prof.placeOfSupply || '',
    discount: 0,
    reverseCharge: 'No' as 'Yes' | 'No',
    rx: {
      rightEye: { sph: '', cyl: '', axis: '', add: '', bc: '', dia: '' },
      leftEye: { sph: '', cyl: '', axis: '', add: '', bc: '', dia: '' },
      pupillaryDistance: '',
      notes: ''
    } as RxRecord
  });

  const [inv, setInv] = useState(() => createInitialState(profile));
  const [activeCatalogRow, setActiveCatalogRow] = useState<number | null>(null);
  const [catalogSearch, setCatalogSearch] = useState('');
  const [isGenerated, setIsGenerated] = useState(false);
  const [confirmModal, setConfirmModal] = useState<{
    title: string;
    message: string;
    confirmLabel?: string;
    variant?: 'danger' | 'default';
    onConfirm: () => void;
  } | null>(null);

  // Customer Autocomplete Suggestions & Customer Modal
  const [allCustomers, setAllCustomers] = useState<Customer[]>([]);
  const [showCustomerModal, setShowCustomerModal] = useState(false);

  useEffect(() => {
    async function fetchCustomers() {
      try {
        const list = await db.getCustomers(profile.id);
        setAllCustomers(list || []);
      } catch (e) {
        console.error(e);
      }
    }
    fetchCustomers();
  }, [profile.id]);

  const selectExistingCustomer = (cust: Customer) => {
    setInv(prev => ({
      ...prev,
      customerName: cust.name,
      mobile: cust.mobile,
      customerAddress: cust.address || prev.customerAddress,
      customerGst: cust.gstNo || prev.customerGst,
      rx: cust.defaultRx || prev.rx
    }));
    showToast(`Loaded details for ${cust.name}`, 'success');
  };

  // Resize handler for splitting panels
  const [editorWidth, setEditorWidth] = useState(500);

  const handleMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startWidth = editorWidth;

    const handleMouseMove = (moveEvent: MouseEvent) => {
      const delta = moveEvent.clientX - startX;
      const maxW = Math.max(500, window.innerWidth - 400);
      const newWidth = Math.max(380, Math.min(maxW, startWidth + delta));
      setEditorWidth(newWidth);
    };

    const handleMouseUp = () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
      document.body.style.cursor = 'default';
    };

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
    document.body.style.cursor = 'col-resize';
  };

  // Catalog Browser Modal States
  const [showCatalogBrowser, setShowCatalogBrowser] = useState(false);
  const [modalSearch, setModalSearch] = useState('');
  const [selectedModalProducts, setSelectedModalProducts] = useState<Product[]>([]);

  const filteredModalCatalog = useMemo(() => {
    const query = modalSearch.trim().toLowerCase();
    if (!query) return catalog;
    return catalog.filter(
      (c) =>
        c.name.toLowerCase().includes(query) ||
        c.hsn.includes(query) ||
        (c.category && c.category.toLowerCase().includes(query))
    );
  }, [modalSearch, catalog]);

  const toggleModalProductSelection = (prod: Product) => {
    setSelectedModalProducts((prev) => {
      const alreadySelected = prev.some((p) => p.name === prod.name);
      if (alreadySelected) {
        return prev.filter((p) => p.name !== prod.name);
      } else {
        return [...prev, prod];
      }
    });
  };

  const handleAddSelectedFromModal = () => {
    if (selectedModalProducts.length === 0) return;

    setInv((prev) => {
      let updatedItems = [...prev.items];

      const firstItem = prev.items[0];
      const isFirstBlank =
        prev.items.length === 1 &&
        !firstItem.description.trim() &&
        !firstItem.hsn.trim() &&
        !firstItem.netRate;

      const newItems = selectedModalProducts.map((prod) => ({
        id: crypto.randomUUID(),
        hsn: prod.hsn || '',
        description: prod.name,
        qty: 1,
        netRate: prod.rate || '',
        gstPct: prod.gstPct !== undefined && prod.gstPct !== null ? prod.gstPct : profile.gstRate,
        unit: prod.unit || 'PCS',
      }));

      if (isFirstBlank) {
        updatedItems = newItems;
      } else {
        updatedItems = [...updatedItems, ...newItems];
      }

      return {
        ...prev,
        items: updatedItems,
      };
    });

    showToast(`Added ${selectedModalProducts.length} items to invoice!`, 'success');
    setSelectedModalProducts([]);
    setModalSearch('');
    setShowCatalogBrowser(false);
  };

  // Sync with profile changes (reset only when switching profiles)
  useEffect(() => {
    setInv(createInitialState(profile));
    setIsGenerated(false);
  }, [profile.id]);

  // Sync pending catalog add from Settings
  useEffect(() => {
    if (pendingCatalogAdd) {
      setInv((prev) => {
        const firstItem = prev.items[0];
        const isFirstBlank =
          prev.items.length === 1 &&
          !firstItem.description.trim() &&
          !firstItem.hsn.trim() &&
          !firstItem.netRate;

        const newItem = {
          id: crypto.randomUUID(),
          hsn: pendingCatalogAdd.hsn || '',
          description: pendingCatalogAdd.name,
          qty: 1,
          netRate: pendingCatalogAdd.rate || '',
          gstPct: pendingCatalogAdd.gstPct !== undefined && pendingCatalogAdd.gstPct !== null ? pendingCatalogAdd.gstPct : profile.gstRate,
          unit: pendingCatalogAdd.unit || 'PCS',
        };

        if (isFirstBlank) {
          return {
            ...prev,
            items: [newItem],
          };
        } else {
          return {
            ...prev,
            items: [...prev.items, newItem],
          };
        }
      });
      clearPendingCatalogAdd();
    }
  }, [pendingCatalogAdd, clearPendingCatalogAdd]);

  const totals = useMemo(() => calcTotals(inv.items, profile, inv.discount), [inv.items, profile, inv.discount]);

  const updateInvField = (k: keyof typeof inv, v: any) => {
    setInv((prev) => ({ ...prev, [k]: v }));
  };

  const updateItemField = (idx: number, k: keyof LineItem, v: any) => {
    setInv((prev) => {
      const updatedItems = prev.items.map((item, i) => {
        if (i === idx) {
          return { ...item, [k]: v };
        }
        return item;
      });
      return { ...prev, items: updatedItems };
    });
  };

  const addItemRow = () => {
    setInv((prev) => ({
      ...prev,
      items: [
        ...prev.items,
        {
          id: crypto.randomUUID(),
          hsn: '',
          description: '',
          qty: 1,
          netRate: '',
          gstPct: profile.gstRate,
          unit: 'PCS',
        },
      ],
    }));
  };

  const deleteItemRow = (idx: number) => {
    if (inv.items.length <= 1) {
      showToast('At least one item is required', 'error');
      return;
    }
    setInv((prev) => ({
      ...prev,
      items: prev.items.filter((_, i) => i !== idx),
    }));
  };

  // Keyboard shortcut listener
  const handleKeyDown = (e: React.KeyboardEvent, idx: number) => {
    if (e.key === 'Enter' && idx === inv.items.length - 1) {
      e.preventDefault();
      addItemRow();
    }
  };

  // Reset editor state
  const handleReset = () => {
    setConfirmModal({
      title: 'Clear Invoice Form',
      message: 'Are you sure you want to clear all current invoice fields? This cannot be undone.',
      confirmLabel: 'Clear Form',
      variant: 'danger',
      onConfirm: () => {
        setConfirmModal(null);
        setInv(createInitialState(profile));
        setIsGenerated(false);
        showToast('Form cleared', 'success');
      },
    });
  };

  // Autocomplete selections
  const filteredCatalog = useMemo(() => {
    const query = catalogSearch.trim().toLowerCase();
    if (!query) {
      return catalog.slice(0, 15); // Return first 15 catalog items to pick directly when focused/empty!
    }
    return catalog.filter(
      (c) =>
        c.name.toLowerCase().includes(query) ||
        c.hsn.includes(query)
    ).slice(0, 15);
  }, [catalogSearch, catalog]);

  const selectCatalogItem = (rowIdx: number, prod: Product) => {
    updateItemField(rowIdx, 'description', prod.name);
    updateItemField(rowIdx, 'hsn', prod.hsn || '');
    updateItemField(rowIdx, 'netRate', prod.rate || '');
    updateItemField(rowIdx, 'gstPct', prod.gstPct !== undefined && prod.gstPct !== null ? prod.gstPct : profile.gstRate);
    updateItemField(rowIdx, 'unit', prod.unit || 'PCS');
    if (prod.isRecurring) {
      updateItemField(rowIdx, 'isRecurring', true);
      updateItemField(rowIdx, 'durationDays', prod.defaultDurationDays || 30);
      updateItemField(rowIdx, 'reminderDays', prod.defaultReminderLeadDays || 7);
    }
    setActiveCatalogRow(null);
    setCatalogSearch('');
  };

  // Save/Generate Action
  const DATE_REGEX = /^\d{2}-\d{2}-\d{4}$/;

  const handleGenerate = async () => {
    if (!inv.customerName.trim()) {
      showToast('Customer name is required', 'error');
      return;
    }

    if (!DATE_REGEX.test(inv.date)) {
      showToast('Invalid date format — use DD-MM-YYYY (e.g. 13-06-2026)', 'error');
      return;
    }
    
    // Check if items are complete
    const incomplete = inv.items.some(it => !it.description.trim() || !it.netRate);
    if (incomplete) {
      showToast('Please fill out descriptions and rates for all items', 'error');
      return;
    }

    setConfirmModal({
      title: 'Confirm Invoice Generation',
      message: `Are you sure you want to generate and save Invoice Number ${inv.invoiceNo} for ₹${totals.grandTotal.toFixed(2)}?`,
      confirmLabel: 'Generate & Save',
      variant: 'default',
      onConfirm: async () => {
        setConfirmModal(null);
        await saveAndGenerateInvoice();
      }
    });
  };

  const saveAndGenerateInvoice = async () => {
    const savedInvoice: Invoice = {
      id: crypto.randomUUID(),
      profileId: profile.id,
      customerName: inv.customerName,
      mobile: inv.mobile,
      customerGst: inv.customerGst,
      date: inv.date,
      invoiceNo: inv.invoiceNo,
      items: inv.items.map(it => ({ 
        ...it, 
        qty: Number(it.qty) || 1, 
        netRate: Number(it.netRate) || 0,
        gstPct: it.gstPct !== undefined ? it.gstPct : null,
        unit: it.unit || 'PCS'
      })),
      profileSnapshot: { ...profile },
      generatedAt: Date.now(),
      status: 'generated',
      customerAddress: inv.customerAddress,
      placeOfSupply: inv.placeOfSupply,
      discount: Number(inv.discount) || 0,
      reverseCharge: inv.reverseCharge,
    };

    // Check and efficiently auto-add new items to profile catalog (time O(N) complexity)
    const currentCatalog = [...catalog];
    let catalogUpdated = false;
    const catalogNameMap = new Map(currentCatalog.map(p => [p.name.toLowerCase(), p]));

    inv.items.forEach((item) => {
      const cleanName = item.description.trim();
      if (!cleanName) return;

      if (!catalogNameMap.has(cleanName.toLowerCase())) {
        const newProduct: Product = {
          id: crypto.randomUUID(),
          name: cleanName,
          hsn: item.hsn || '',
          rate: String(item.netRate || '0'),
          category: 'Auto-Added',
          gstPct: item.gstPct !== undefined ? item.gstPct : null,
          unit: item.unit || 'PCS',
        };
        currentCatalog.push(newProduct);
        catalogNameMap.set(cleanName.toLowerCase(), newProduct);
        catalogUpdated = true;
      }
    });

    if (catalogUpdated) {
      onUpdateCatalog(currentCatalog);
    }

    // Save to history using SQLite DB layer
    try {
      await db.upsertInvoice(savedInvoice.id, profile.id, savedInvoice);
    } catch (err) {
      console.error('Failed to save invoice:', err);
      showToast('Error saving invoice to database', 'error');
      return;
    }

    // Auto-create / update Customer record
    try {
      const existingCustomer = allCustomers.find(c => c.mobile === inv.mobile.trim());
      const customerId = existingCustomer?.id || crypto.randomUUID();
      const customerRecord: Customer = {
        id: customerId,
        profileId: profile.id,
        name: inv.customerName.trim().toUpperCase(),
        mobile: inv.mobile.trim(),
        address: inv.customerAddress,
        gstNo: inv.customerGst,
        defaultRx: inv.rx,
        createdAt: existingCustomer?.createdAt || Date.now(),
        updatedAt: Date.now()
      };
      await db.upsertCustomer(customerId, profile.id, customerRecord);

      // Auto-create linked Order record
      const hasRecurring = inv.items.some(it => it.isRecurring);
      const recurringItem = inv.items.find(it => it.isRecurring) || inv.items[0];

      let recurringMaster = undefined;
      if (hasRecurring) {
        const boxQty = Number(recurringItem.qty) || 1;
        const durationDays = recurringItem.durationDays || 30;
        const reminderDays = recurringItem.reminderDays || 7;
        
        // Parse date for due date calculation
        let purchaseDateIso = new Date().toISOString().split('T')[0];
        const dateParts = inv.date.split('-');
        if (dateParts.length === 3) {
          purchaseDateIso = `${dateParts[2]}-${dateParts[1]}-${dateParts[0]}`;
        }
        const pDate = new Date(purchaseDateIso);
        const totalDays = boxQty * durationDays;
        const exDate = new Date(pDate.getTime() + totalDays * 24 * 60 * 60 * 1000);
        const remDate = new Date(exDate.getTime() - reminderDays * 24 * 60 * 60 * 1000);

        const firstCycle = {
          id: crypto.randomUUID(),
          cycleNumber: 1,
          purchaseDate: purchaseDateIso,
          boxQuantity: boxQty,
          durationDays,
          reminderDays,
          exhaustionDate: exDate.toISOString().split('T')[0],
          reminderDueDate: remDate.toISOString().split('T')[0],
          reminderStage: 1 as const,
          status: 'pending' as const,
          invoiceId: savedInvoice.id,
          invoiceNo: savedInvoice.invoiceNo
        };

        recurringMaster = {
          productName: recurringItem.description,
          cycles: [firstCycle],
          activeCycleId: firstCycle.id
        };
      }

      const generatedOrder = {
        id: crypto.randomUUID(),
        profileId: profile.id,
        orderNumber: `ORD-${savedInvoice.invoiceNo}`,
        invoiceId: savedInvoice.id,
        invoiceNo: savedInvoice.invoiceNo,
        customerId,
        customerName: savedInvoice.customerName,
        mobile: savedInvoice.mobile,
        orderType: hasRecurring ? ('recurring' as const) : ('spectacles' as const),
        initialOrderDate: new Date().toISOString().split('T')[0],
        items: savedInvoice.items.map(it => ({
          id: it.id,
          name: it.description,
          qty: it.qty,
          rate: Number(it.netRate) || 0,
          type: (it.isRecurring ? 'recurring' : 'spectacles') as any
        })),
        rx: inv.rx,
        recurringMaster,
        totalAmount: totals.grandTotal,
        status: 'completed' as const,
        createdAt: Date.now()
      };

      await db.upsertOrder(generatedOrder.id, profile.id, generatedOrder);
    } catch (orderErr) {
      console.error('Failed to auto-create customer or order record:', orderErr);
    }

    // Increment profile counter
    const updatedProfile: Profile = {
      ...profile,
      invoiceCounter: (profile.invoiceCounter || 1) + 1,
    };
    onSaveProfile(updatedProfile);
    setIsGenerated(true);
    showToast('Invoice generated & saved!', 'success');
  };

  // Export PDF (supports Electron Native dialog and Browser fallback)
  const handleExportPDF = async () => {
    const el = document.getElementById('bill-preview');
    if (!el) return;

    showToast('Preparing PDF document...');
    try {
      // Dynamic imports for performance
      const html2canvas = (await import('html2canvas')).default;
      const { jsPDF } = await import('jspdf');

      const canvas = await html2canvas(el, {
        scale: 2,
        useCORS: true,
        backgroundColor: '#ffffff',
      });

      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4',
      });

      const imgWidth = 210;
      const imgHeight = (canvas.height * imgWidth) / canvas.width;
      
      pdf.addImage(canvas.toDataURL('image/png'), 'PNG', 0, 0, imgWidth, imgHeight);

      const filename = `${profile.name.replace(/\s+/g, '_')}_${inv.invoiceNo.replace(/[\/\\]/g, '-')}_${inv.date}.pdf`;

      if (window.electronAPI) {
        const pdfBase64 = pdf.output('datauristring').split(',')[1];
        const res = await window.electronAPI.saveFile(filename, pdfBase64);
        if (res.success) {
          showToast(`PDF saved to ${res.filePath}`, 'success');
        } else if (!res.canceled) {
          showToast('Failed to save PDF file.', 'error');
        }
      } else {
        // Fallback for browser
        pdf.save(filename);
        showToast('PDF downloaded successfully!', 'success');
      }
    } catch (err: any) {
      console.error(err);
      showToast('Error exporting PDF: ' + err.message, 'error');
    }
  };

  // Export PNG (supports Electron Native dialog and Browser fallback)
  const handleExportImage = async () => {
    const el = document.getElementById('bill-preview');
    if (!el) return;

    showToast('Preparing PNG image...');
    try {
      const html2canvas = (await import('html2canvas')).default;
      const canvas = await html2canvas(el, {
        scale: 2,
        useCORS: true,
        backgroundColor: '#ffffff',
      });

      const filename = `${profile.name.replace(/\s+/g, '_')}_${inv.invoiceNo.replace(/[\/\\]/g, '-')}_${inv.date}.png`;
      const base64Data = canvas.toDataURL('image/png').split(',')[1];

      if (window.electronAPI) {
        const res = await window.electronAPI.saveFile(filename, base64Data);
        if (res.success) {
          showToast(`Image saved to ${res.filePath}`, 'success');
        } else if (!res.canceled) {
          showToast('Failed to save image file.', 'error');
        }
      } else {
        const url = canvas.toDataURL('image/png');
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        showToast('Image downloaded successfully!', 'success');
      }
    } catch (err: any) {
      console.error(err);
      showToast('Error exporting image: ' + err.message, 'error');
    }
  };

  const handlePrint = () => {
    if (window.electronAPI) {
      window.electronAPI.printApp();
    } else {
      window.print();
    }
  };

  return (
    <div className="invoice-editor">
      <style>{`
        .resize-handle {
          width: 8px;
          background-color: transparent;
          cursor: col-resize;
          z-index: 10;
          transition: background-color var(--transition-fast);
          position: relative;
          align-self: stretch;
          flex-shrink: 0;
        }
        .resize-handle::after {
          content: '';
          position: absolute;
          top: 0;
          bottom: 0;
          left: 3px;
          width: 2px;
          background-color: var(--border-color);
          transition: background-color var(--transition-fast), width var(--transition-fast), left var(--transition-fast);
        }
        .resize-handle:hover::after,
        .resize-handle:active::after {
          background-color: var(--color-primary);
          width: 4px;
          left: 2px;
        }
      `}</style>
      {/* Editor Form */}
      <div className="editor-form-panel" style={{ width: editorWidth, minWidth: editorWidth, maxWidth: editorWidth }}>
        
        {/* Section: Customer Details */}
        <div className="form-section">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
            <div className="form-section-title" style={{ margin: 0 }}>Customer Details</div>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              style={{ fontSize: '11px', display: 'flex', alignItems: 'center', gap: '5px', color: 'var(--color-primary)' }}
              onClick={() => setShowCustomerModal(true)}
              disabled={isGenerated}
            >
              <User size={13} /> Select / Create Customer
            </button>
          </div>
          
          {inv.customerName ? (
            <div className="selected-customer-summary">
              <strong>{inv.customerName}</strong>
              <span>{inv.mobile || 'No mobile number'}{inv.customerAddress ? ` • ${inv.customerAddress}` : ''}</span>
              {inv.customerGst && <span>GSTIN: {inv.customerGst}</span>}
            </div>
          ) : (
            <div className="empty-customer-summary">Choose a saved customer or create a new one to continue.</div>
          )}

          <div className="form-grid">
            <div className="form-group">
              <label className="form-label">Invoice Date</label>
              <input
                type="text"
                className="form-input"
                placeholder="DD-MM-YYYY"
                disabled={isGenerated}
                value={inv.date}
                onChange={(e) => updateInvField('date', e.target.value)}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Invoice Number</label>
              <input
                type="text"
                className="form-input"
                disabled={isGenerated}
                value={inv.invoiceNo}
                onChange={(e) => updateInvField('invoiceNo', e.target.value)}
              />
            </div>
          </div>
        </div>

        {/* Section: Line Items */}
        <div className="form-section">
          <div className="form-section-title">Invoice Line Items</div>
          
          <div className="editor-items-container">
            <table className="editor-table">
              <thead>
                <tr>
                  <th style={{ width: '12%' }}>{profile.hsnLabel || 'HSN'}</th>
                  <th style={{ width: '32%' }}>Description</th>
                  <th style={{ width: '10%' }}>Qty</th>
                  <th style={{ width: '10%' }}>Unit</th>
                  <th style={{ width: '15%' }}>Rate (Incl. Tax)</th>
                  <th style={{ width: '13%' }}>GST</th>
                  <th style={{ width: '8%' }}></th>
                </tr>
              </thead>
              <tbody>
                {inv.items.map((item, idx) => {
                  const itemGst = item.gstPct !== null && item.gstPct !== undefined ? item.gstPct : profile.gstRate;
                  const itemRateInclTax = parseFloat(item.netRate as string) || 0;
                  const itemNet = itemRateInclTax / (1 + itemGst / 100);
                  const itemTotal = itemRateInclTax * (Number(item.qty) || 0);

                  return (
                    <tr key={item.id}>
                      <td>
                        <input
                          type="text"
                          className="table-input"
                          placeholder={profile.hsnLabel || 'HSN'}
                          disabled={isGenerated}
                          value={item.hsn}
                          onChange={(e) => updateItemField(idx, 'hsn', e.target.value)}
                        />
                      </td>
                      <td className="autocomplete-wrap">
                        <input
                          type="text"
                          className="table-input"
                          placeholder="Description"
                          disabled={isGenerated}
                          value={item.description}
                          onChange={(e) => {
                            updateItemField(idx, 'description', e.target.value);
                            setCatalogSearch(e.target.value);
                            setActiveCatalogRow(idx);
                          }}
                          onFocus={() => {
                            setCatalogSearch(item.description || '');
                            setActiveCatalogRow(idx);
                          }}
                          onBlur={() => {
                            // Delay to allow item clicks
                            setTimeout(() => {
                              if (activeCatalogRow === idx) setActiveCatalogRow(null);
                            }, 200);
                          }}
                        />

                        {/* Autocomplete Dropdown list */}
                        {activeCatalogRow === idx && filteredCatalog.length > 0 && (
                          <div className="autocomplete-list">
                            {filteredCatalog.map((prod, pIdx) => (
                              <div
                                key={pIdx}
                                className="autocomplete-item"
                                onMouseDown={() => selectCatalogItem(idx, prod)}
                              >
                                <span>{prod.name}</span>
                                <span className="rate">₹{Number(prod.rate || 0).toFixed(2)}</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </td>
                      <td>
                        <input
                          type="number"
                          className="table-input num"
                          placeholder="1"
                          disabled={isGenerated}
                          min="1"
                          value={item.qty}
                          onChange={(e) => updateItemField(idx, 'qty', Number(e.target.value))}
                        />
                      </td>
                      <td>
                        <input
                          type="text"
                          className="table-input"
                          placeholder="PCS"
                          disabled={isGenerated}
                          value={item.unit || ''}
                          onChange={(e) => updateItemField(idx, 'unit', e.target.value.toUpperCase())}
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          className="table-input num"
                          placeholder="0.00"
                          disabled={isGenerated}
                          value={item.netRate}
                          onChange={(e) => updateItemField(idx, 'netRate', e.target.value)}
                          onKeyDown={(e) => handleKeyDown(e, idx)}
                        />
                      </td>
                      <td>
                        <select
                          className="table-input"
                          style={{ padding: '4px', background: 'var(--bg-input)', color: 'var(--color-text)', border: 'none', borderRadius: 'var(--radius-sm)' }}
                          disabled={isGenerated}
                          value={item.gstPct ?? profile.gstRate}
                          onChange={(e) => {
                            updateItemField(idx, 'gstPct', Number(e.target.value));
                          }}
                        >
                          {profile.gstRate !== 18 && profile.gstRate !== 5 && (
                            <option value={profile.gstRate}>{profile.gstRate}%</option>
                          )}
                          <option value="18">18%</option>
                          <option value="5">5%</option>
                        </select>
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <button
                          type="button"
                          className="table-row-del"
                          disabled={isGenerated}
                          onClick={() => deleteItemRow(idx)}
                        >
                          &times;
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {!isGenerated && (
            <div style={{ display: 'flex', gap: '8px' }}>
              <button type="button" className="add-row-btn" style={{ flex: 1 }} onClick={addItemRow}>
                + Add Blank Row
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                style={{ flex: 1, borderStyle: 'dashed', borderRadius: 'var(--radius-md)', fontSize: '11px', fontWeight: 600, padding: '8px' }}
                onClick={() => setShowCatalogBrowser(true)}
              >
                + Add From Catalog
              </button>
            </div>
          )}


        </div>

        {/* Section: Live Calculations Totals */}
        <div className="form-totals-panel">
          {totals.discount > 0 && (
            <div className="totals-row">
              <span>Sub Total (Before Discount)</span>
              <span className="val">₹{totals.subTotalBeforeDiscount.toFixed(2)}</span>
            </div>
          )}
          <div className="totals-row" style={{ alignItems: 'center' }}>
            <span>Discount (₹)</span>
            <span className="val">
              <input
                type="number"
                className="table-input num"
                style={{ width: '80px', textAlign: 'right', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-sm)', padding: '4px', background: 'var(--bg-input)', color: 'var(--color-text)' }}
                placeholder="0.00"
                min="0"
                disabled={isGenerated}
                value={inv.discount || ''}
                onChange={(e) => updateInvField('discount', e.target.value === '' ? 0 : Number(e.target.value))}
              />
            </span>
          </div>
          <div className="totals-row">
            <span>Taxable Sub Total (After Discount)</span>
            <span className="val">₹{totals.subTotal.toFixed(2)}</span>
          </div>
          <div className="totals-row">
            <span>GST Tax Amount</span>
            <span className="val">₹{totals.totalGst.toFixed(2)}</span>
          </div>
          <div className="totals-row">
            <span>CGST{totals.cgstPct !== '' ? ` (${totals.cgstPct}%)` : ''}</span>
            <span className="val">₹{totals.cgst.toFixed(2)}</span>
          </div>
          <div className="totals-row">
            <span>SGST{totals.sgstPct !== '' ? ` (${totals.sgstPct}%)` : ''}</span>
            <span className="val">₹{totals.sgst.toFixed(2)}</span>
          </div>
          {Math.abs(totals.roundOff) > 0.001 && (
            <div className="totals-row">
              <span>Round Off</span>
              <span className="val">
                {totals.roundOff >= 0 ? '+' : '-'}₹{Math.abs(totals.roundOff).toFixed(2)}
              </span>
            </div>
          )}
          <div className="totals-row grand">
            <span>Grand Total</span>
            <span className="val">₹{totals.grandTotal.toFixed(2)}</span>
          </div>
        </div>

        {/* Action button rows */}
        <div style={{ display: 'flex', gap: '8px', marginTop: '20px', flexWrap: 'wrap' }}>
          {!isGenerated ? (
            <>
              <button className="btn btn-primary" style={{ flex: 1 }} onClick={handleGenerate}>
                <Save size={14} /> Generate Invoice
              </button>
              <button className="btn btn-ghost" onClick={handleReset}>
                <RotateCcw size={14} /> Clear
              </button>
            </>
          ) : (
            <>
              <button className="btn btn-primary" style={{ flex: 1 }} onClick={() => {
                setConfirmModal({
                  title: 'Start New Invoice',
                  message: 'Have you exported or saved the current invoice (PDF/Image/Print)? Starting a new invoice will clear the current form.',
                  confirmLabel: 'Yes, New Invoice',
                  variant: 'default',
                  onConfirm: () => {
                    setConfirmModal(null);
                    setInv(createInitialState(profile));
                    setIsGenerated(false);
                    showToast('Ready for new invoice', 'success');
                  },
                });
              }}>
                <Plus size={14} /> New Invoice
              </button>
              <button className="btn btn-ghost" onClick={handleExportPDF}>
                <FileText size={14} /> Save PDF
              </button>
              <button className="btn btn-ghost" onClick={handleExportImage}>
                <ImageIcon size={14} /> Save Image
              </button>
              <button className="btn btn-ghost" onClick={handlePrint}>
                <Printer size={14} /> Print
              </button>
            </>
          )}
        </div>
      </div>

      {/* Resizer Handle */}
      <div 
        className="resize-handle"
        onMouseDown={handleMouseDown}
      />

      {/* Editor Live Preview */}
      <div className="preview-interactive-panel">
        <div className="preview-header-bar">
          <h3>Live Invoice Preview</h3>
          <div className="preview-actions">
            <button className="btn-icon" onClick={handleExportPDF} title="Export PDF">
              <FileText size={14} />
            </button>
            <button className="btn-icon" onClick={handleExportImage} title="Export PNG Image">
              <ImageIcon size={14} />
            </button>
            <button className="btn-icon" onClick={handlePrint} title="Direct System Print">
              <Printer size={14} />
            </button>
          </div>
        </div>

        <InvoicePreview invoice={inv} profile={profile} />
      </div>

      {/* Catalog Browser Modal (Add multiple at once) */}
      {showCatalogBrowser && (
        <div className="modal-backdrop" onClick={() => setShowCatalogBrowser(false)}>
          <div className="modal-card" style={{ maxWidth: '640px' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Browse Product Catalog ({profile.bizName})</h3>
              <button className="btn-icon" onClick={() => setShowCatalogBrowser(false)}>
                <X size={14} />
              </button>
            </div>
            
            <div className="modal-body" style={{ maxHeight: '60vh', overflowY: 'auto' }}>
              {/* Search filter */}
              <div className="autocomplete-wrap" style={{ marginBottom: '16px' }}>
                <input
                  type="text"
                  className="form-input"
                  style={{ width: '100%', paddingLeft: '32px' }}
                  placeholder="Filter catalog products..."
                  value={modalSearch}
                  onChange={(e) => setModalSearch(e.target.value)}
                />
                <Search
                  size={16}
                  style={{
                    position: 'absolute',
                    left: '10px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    color: 'var(--color-text-darker)',
                  }}
                />
              </div>

              {/* Products List */}
              {filteredModalCatalog.length === 0 ? (
                <div className="empty-state" style={{ padding: '24px 0' }}>
                  <AlertTriangle size={32} />
                  <h4>No catalog items found</h4>
                  <p>Add products in settings or search another query.</p>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {filteredModalCatalog.map((prod) => {
                    const isSelected = selectedModalProducts.some((p) => p.name === prod.name);
                    return (
                      <div
                        key={prod.id || prod.name}
                        className="profile-row-item"
                        style={{
                          margin: 0,
                          cursor: 'pointer',
                          borderColor: isSelected ? 'var(--color-primary)' : 'var(--border-color)',
                          backgroundColor: isSelected ? 'var(--bg-active)' : 'var(--bg-card)',
                        }}
                        onClick={() => toggleModalProductSelection(prod)}
                      >
                        <div className="info" style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                          <input
                            type="checkbox"
                            checked={isSelected}
                            readOnly
                            style={{ cursor: 'pointer' }}
                          />
                          <div>
                            <h4 style={{ margin: 0 }}>{prod.name}</h4>
                            <p style={{ fontSize: '11px', color: 'var(--color-text-muted)', margin: '2px 0 0' }}>
                              HSN: {prod.hsn || '—'} • Category: {prod.category || 'General'}
                            </p>
                          </div>
                        </div>
                        <div className="table-text-display" style={{ color: 'var(--color-primary)', fontWeight: 600 }}>
                          ₹{Number(prod.rate || 0).toFixed(2)}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="modal-footer">
              <button className="btn btn-ghost" onClick={() => setShowCatalogBrowser(false)}>
                Cancel
              </button>
              <button
                className="btn btn-primary"
                disabled={selectedModalProducts.length === 0}
                onClick={handleAddSelectedFromModal}
              >
                Add Selected ({selectedModalProducts.length})
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Customer Modal: Select or Create on the fly */}
      <CustomerModal
        isOpen={showCustomerModal}
        onClose={() => setShowCustomerModal(false)}
        profileId={profile.id}
        initialQuery={inv.customerName}
        customers={allCustomers}
        showToast={showToast}
        onSelectCustomer={selectExistingCustomer}
        onCustomerCreatedOrUpdated={(newCust) => {
          setAllCustomers((prev) => {
            const idx = prev.findIndex((c) => c.id === newCust.id);
            if (idx >= 0) {
              const updated = [...prev];
              updated[idx] = newCust;
              return updated;
            }
            return [newCust, ...prev];
          });
        }}
      />

      {/* Confirm Modal */}
      {confirmModal && (
        <ConfirmModal
          title={confirmModal.title}
          message={confirmModal.message}
          confirmLabel={confirmModal.confirmLabel}
          variant={confirmModal.variant}
          onConfirm={confirmModal.onConfirm}
          onCancel={() => setConfirmModal(null)}
        />
      )}
    </div>
  );
}
