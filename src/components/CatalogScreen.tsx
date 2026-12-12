import React, { useState } from 'react';
import { Profile, Product } from '../types';
import ConfirmModal from './ConfirmModal';
import { Plus, Edit2, Trash2, Download, Upload } from 'lucide-react';
import { sanitizeCsvCell } from '../utils/csv';

interface CatalogScreenProps {
  catalog: Product[];
  onUpdateCatalog: (newCatalog: Product[]) => void;
  onAddToInvoice: (prod: Product) => void;
  showToast: (msg: string, type?: 'success' | 'error') => void;
  profile?: Profile;
}

export default function CatalogScreen({
  catalog,
  onUpdateCatalog,
  onAddToInvoice,
  showToast,
  profile,
}: CatalogScreenProps) {
  const [catEditingIndex, setCatEditingIndex] = useState<number | null>(null);
  const [catForm, setCatForm] = useState<Product>({
    name: '',
    hsn: '',
    rate: '',
    category: '',
    gstPct: profile?.gstRate || 18,
    unit: 'PCS',
    isRecurring: false,
    defaultBoxQuantity: 1,
    defaultDurationDays: 30,
    defaultReminderLeadDays: 7,
  });
  const [confirmModal, setConfirmModal] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    onConfirm: () => void;
  }>({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: () => { },
  });

  React.useEffect(() => {
    if (catEditingIndex === null) {
      setCatForm((f) => ({ ...f, gstPct: profile?.gstRate || 18 }));
    }
  }, [profile?.gstRate, catEditingIndex]);

  const saveCatalogItem = () => {
    if (!catForm.name.trim()) {
      showToast('Product name is required', 'error');
      return;
    }

    const updated = [...catalog];
    if (catEditingIndex !== null) {
      updated[catEditingIndex] = { ...catForm, name: catForm.name.trim() };
      showToast('Product updated in catalog', 'success');
    } else {
      updated.push({ ...catForm, name: catForm.name.trim() });
      showToast('Product added to catalog', 'success');
    }

    onUpdateCatalog(updated);
    setCatEditingIndex(null);
    setCatForm({
      name: '',
      hsn: '',
      rate: '',
      category: '',
      gstPct: profile?.gstRate || 18,
      unit: 'PCS',
      isRecurring: false,
      defaultBoxQuantity: 1,
      defaultDurationDays: 30,
      defaultReminderLeadDays: 7,
    });
  };

  const deleteCatalogItem = (index: number) => {
    setConfirmModal({
      isOpen: true,
      title: 'Delete Product?',
      message: `Are you sure you want to remove "${catalog[index].name}" from your catalog?`,
      onConfirm: () => {
        const updated = catalog.filter((_, idx) => idx !== index);
        onUpdateCatalog(updated);
        showToast('Product removed', 'success');
        setConfirmModal((prev) => ({ ...prev, isOpen: false }));
      },
    });
  };

  const editCatalogItem = (index: number) => {
    const item = catalog[index];
    setCatEditingIndex(index);
    setCatForm({
      name: item.name,
      hsn: item.hsn,
      rate: item.rate,
      category: item.category,
      gstPct: item.gstPct ?? (profile?.gstRate || 18),
      unit: item.unit || 'PCS',
      isRecurring: item.isRecurring || false,
      defaultBoxQuantity: item.defaultBoxQuantity || 1,
      defaultDurationDays: item.defaultDurationDays || 30,
      defaultReminderLeadDays: item.defaultReminderLeadDays || 7,
    });
  };

  const exportCatalogCSV = () => {
    if (catalog.length === 0) {
      showToast('Catalog is empty', 'error');
      return;
    }
    const headers = ['Product Name', 'HSN Code', 'Default Net Rate', 'Category', 'GST Rate (%)', 'Unit'];
    const rows = catalog.map((item) => [
      sanitizeCsvCell(item.name),
      sanitizeCsvCell(item.hsn),
      item.rate || '0',
      sanitizeCsvCell(item.category),
      item.gstPct !== undefined && item.gstPct !== null ? item.gstPct : profile?.gstRate || 18,
      sanitizeCsvCell(item.unit || 'PCS'),
    ]);
    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `CentraGST_Catalog_${new Date().toISOString().split('T')[0]}.csv`;
    link.click();
    showToast('Catalog exported as CSV!', 'success');
  };

  const importCatalogCSV = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const text = event.target?.result as string;
        const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
        if (lines.length < 2) {
          showToast('CSV file appears empty or missing headers', 'error');
          return;
        }

        const newItems: Product[] = [];
        for (let i = 1; i < lines.length; i++) {
          const matches = lines[i].match(/(".*?"|[^",\s]+)(?=\s*,|\s*$)/g);
          if (matches && matches.length >= 1) {
            const name = matches[0]?.replace(/^"|"$/g, '').trim() || '';
            const hsn = matches[1]?.replace(/^"|"$/g, '').trim() || '';
            const rate = matches[2]?.replace(/^"|"$/g, '').trim() || '';
            const category = matches[3]?.replace(/^"|"$/g, '').trim() || '';
            const gstPctRaw = matches[4]?.replace(/^"|"$/g, '').trim();
            const gstPct = gstPctRaw !== undefined && gstPctRaw !== '' ? Number(gstPctRaw) : profile?.gstRate || 18;
            const unit = matches[5]?.replace(/^"|"$/g, '').trim() || 'PCS';
            if (name) {
              newItems.push({ name, hsn, rate, category, gstPct, unit });
            }
          }
        }

        if (newItems.length > 0) {
          onUpdateCatalog([...catalog, ...newItems]);
          showToast(`Imported ${newItems.length} products!`, 'success');
        } else {
          showToast('No valid product rows found in CSV', 'error');
        }
      } catch {
        showToast('Failed to parse CSV file', 'error');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div style={{ width: '100%', padding: '20px' }}>
      <div className="form-section" style={{ marginBottom: '20px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
          <h3 style={{ margin: 0, fontSize: '15px' }}>Product & Service Catalog</h3>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button className="btn btn-ghost btn-sm" onClick={exportCatalogCSV}>
              <Download size={14} /> Export CSV
            </button>
            <label className="btn btn-ghost btn-sm" style={{ cursor: 'pointer', margin: 0 }}>
              <Upload size={14} /> Import CSV
              <input type="file" accept=".csv" style={{ display: 'none' }} onChange={importCatalogCSV} />
            </label>
          </div>
        </div>

        {/* Add/Edit Form */}
        <div style={{ padding: '16px', background: 'rgba(255,255,255,0.03)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)', marginBottom: '16px' }}>
          <div className="form-grid">
            <div className="form-group">
              <label className="form-label">Product / Service Name *</label>
              <input
                type="text"
                className="form-input"
                placeholder="e.g. Ray-Ban Wayfarer"
                value={catForm.name}
                onChange={(e) => setCatForm((f) => ({ ...f, name: e.target.value }))}
              />
            </div>
            <div className="form-group">
              <label className="form-label">{profile?.hsnLabel || 'HSN'} Code</label>
              <input
                type="text"
                className="form-input"
                placeholder="e.g. 9003"
                value={catForm.hsn}
                onChange={(e) => setCatForm((f) => ({ ...f, hsn: e.target.value }))}
              />
            </div>
          </div>

          <div className="form-grid">
            <div className="form-group">
              <label className="form-label">Default Rate (₹ Incl. Tax)</label>
              <input
                type="number"
                className="form-input"
                placeholder="0.00"
                value={catForm.rate}
                onChange={(e) => setCatForm((f) => ({ ...f, rate: e.target.value }))}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Category</label>
              <select
                className="form-input"
                style={{ background: 'var(--bg-input)', color: 'var(--color-text)', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-sm)', padding: '8px' }}
                value={catForm.category}
                onChange={(e) => setCatForm((f) => ({ ...f, category: e.target.value }))}
              >
                <option value="">Select Category...</option>
                <option value="Spectacle Frame">Spectacle Frame</option>
                <option value="Spectacle Lens">Spectacle Lens</option>
                <option value="Sunglasses">Sunglasses</option>
                <option value="Contact Lens">Contact Lens</option>
                <option value="Contact Lens Solution">Contact Lens Solution</option>
                <option value="Reading Glass">Reading Glass</option>
                <option value="Misc and Accessories">Misc and Accessories</option>
              </select>
            </div>
          </div>

          <div className="form-grid">
            <div className="form-group">
              <label className="form-label">GST Rate Slab</label>
              <select
                className="form-input"
                style={{ background: 'var(--bg-input)', color: 'var(--color-text)', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-sm)', padding: '8px' }}
                value={catForm.gstPct === null || catForm.gstPct === undefined ? profile?.gstRate || 18 : catForm.gstPct}
                onChange={(e) => setCatForm((f) => ({ ...f, gstPct: Number(e.target.value) }))}
              >
                <option value={0}>0% (Nil Rated)</option>
                <option value={5}>5% GST</option>
                <option value={12}>12% GST</option>
                <option value={18}>18% GST</option>
                <option value={28}>28% GST</option>
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Default Unit (e.g. PCS, BOX)</label>
              <input
                type="text"
                className="form-input"
                placeholder="PCS"
                value={catForm.unit || ''}
                onChange={(e) => setCatForm((f) => ({ ...f, unit: e.target.value.toUpperCase() }))}
              />
            </div>
          </div>

          {/* Recurring Consumable Presets */}
          <div style={{ marginTop: '12px', padding: '12px', background: 'rgba(255,255,255,0.02)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-color)' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontWeight: 600, fontSize: '13px' }}>
              <input
                type="checkbox"
                checked={!!catForm.isRecurring}
                onChange={(e) => setCatForm((f) => ({ ...f, isRecurring: e.target.checked }))}
              />
              Mark as Recurring Purchase (e.g. Contact Lenses / Consumables)
            </label>

            {catForm.isRecurring && (
              <div className="form-grid" style={{ marginTop: '10px' }}>
                <div className="form-group">
                  <label className="form-label">Default No. of Boxes</label>
                  <input
                    type="number"
                    min="1"
                    className="form-input"
                    placeholder="e.g. 2"
                    value={catForm.defaultBoxQuantity || 1}
                    onChange={(e) => setCatForm((f) => ({ ...f, defaultBoxQuantity: Math.max(1, Number(e.target.value)) }))}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Default Wear Duration (Days / Box)</label>
                  <input
                    type="number"
                    className="form-input"
                    placeholder="e.g. 30"
                    value={catForm.defaultDurationDays || 30}
                    onChange={(e) => setCatForm((f) => ({ ...f, defaultDurationDays: Number(e.target.value) }))}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Default Reminder Lead (Days Before Run-out)</label>
                  <input
                    type="number"
                    className="form-input"
                    placeholder="e.g. 7"
                    value={catForm.defaultReminderLeadDays || 7}
                    onChange={(e) => setCatForm((f) => ({ ...f, defaultReminderLeadDays: Number(e.target.value) }))}
                  />
                </div>
              </div>
            )}
          </div>

          <div style={{ display: 'flex', gap: '10px', marginTop: '16px' }}>
            <button className="btn btn-primary btn-sm" onClick={saveCatalogItem}>
              {catEditingIndex !== null ? 'Update Product' : 'Add Product'}
            </button>
            {catEditingIndex !== null && (
              <button
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  setCatEditingIndex(null);
                  setCatForm({
                    name: '',
                    hsn: '',
                    rate: '',
                    category: '',
                    gstPct: profile?.gstRate || 18,
                    unit: 'PCS',
                    isRecurring: false,
                    defaultBoxQuantity: 1,
                    defaultDurationDays: 30,
                    defaultReminderLeadDays: 7,
                  });
                }}
              >
                Cancel
              </button>
            )}
          </div>
        </div>

        {/* Catalog List */}
        {catalog.length === 0 ? (
          <p style={{ fontSize: '13px', color: 'var(--color-text-muted)' }}>Your product catalog is empty.</p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {catalog.map((item, idx) => (
              <div
                key={idx}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '10px 14px',
                  background: 'rgba(255,255,255,0.02)',
                  border: '1px solid var(--border-color)',
                  borderRadius: 'var(--radius-sm)',
                }}
              >
                <div>
                  <div style={{ fontWeight: 600, fontSize: '13px' }}>{item.name}</div>
                  <div style={{ fontSize: '11px', color: 'var(--color-text-muted)' }}>
                    {profile?.hsnLabel || 'HSN'}: {item.hsn || 'None'} • Rate: ₹{Number(item.rate || 0).toFixed(2)} (Incl. Tax) • GST:{' '}
                    {item.gstPct !== undefined && item.gstPct !== null ? `${item.gstPct}%` : `${profile?.gstRate || 18}%`} • Unit: {item.unit || 'PCS'} • Category:{' '}
                    {item.category || 'General'}
                    {item.isRecurring && (
                      <span style={{ color: 'var(--color-primary)', marginLeft: '6px' }}>
                        • Recurring ({item.defaultBoxQuantity || 1} box × {item.defaultDurationDays || 30}d)
                      </span>
                    )}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '6px' }}>
                  {profile?.enableInvoicing !== false && (
                    <button
                      className="btn btn-ghost btn-sm"
                      onClick={() => onAddToInvoice(item)}
                      title="Add to Invoice"
                      style={{ color: 'var(--color-primary)' }}
                    >
                      <Plus size={14} /> Add
                    </button>
                  )}
                  <button className="btn btn-ghost btn-sm" onClick={() => editCatalogItem(idx)}>
                    <Edit2 size={14} />
                  </button>
                  <button className="btn btn-danger btn-sm" onClick={() => deleteCatalogItem(idx)}>
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {confirmModal.isOpen && (
        <ConfirmModal
          title={confirmModal.title}
          message={confirmModal.message}
          onConfirm={confirmModal.onConfirm}
          onCancel={() => setConfirmModal((prev) => ({ ...prev, isOpen: false }))}
        />
      )}
    </div>
  );
}
