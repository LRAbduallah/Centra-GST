import React, { useState } from 'react';
import { Profile, Product } from '../types';
import ProfileModal from './ProfileModal';
import ConfirmModal from './ConfirmModal';
import { db } from '../db';
import { Plus, Edit2, Trash2, Download, Upload, Shield, CheckCircle, AlertTriangle } from 'lucide-react';
import { sanitizeCsvCell } from '../utils/csv';

interface SettingsScreenProps {
  profiles: Profile[];
  onUpdateProfile: (p: Profile) => void;
  onAddProfile: (p: Profile) => void;
  onDeleteProfile: (id: string) => void;
  catalog: Product[];
  onUpdateCatalog: (newCatalog: Product[]) => void;
  onAddToInvoice: (prod: Product) => void;
  showToast: (msg: string, type?: 'success' | 'error') => void;
  profile?: Profile;
}

export default function SettingsScreen({
  profiles,
  onUpdateProfile,
  onAddProfile,
  onDeleteProfile,
  catalog,
  onUpdateCatalog,
  onAddToInvoice,
  showToast,
  profile,
}: SettingsScreenProps) {
  const [activeTab, setActiveTab] = useState<'profiles' | 'cautions' | 'backup'>('profiles');
  const [editingProfile, setEditingProfile] = useState<Profile | undefined>(undefined);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [confirmModal, setConfirmModal] = useState<{
    title: string;
    message: string;
    confirmLabel?: string;
    variant?: 'danger' | 'default';
    onConfirm: () => void;
  } | null>(null);

  // Caution threshold settings state
  const [thresholdRed, setThresholdRed] = useState<number>(3);
  const [thresholdYellow, setThresholdYellow] = useState<number>(7);

  React.useEffect(() => {
    async function loadThresholds() {
      try {
        const [r, y] = await Promise.all([
          db.getSetting('threshold_red_days'),
          db.getSetting('threshold_yellow_days')
        ]);
        if (r !== null && r !== undefined) setThresholdRed(Number(r));
        if (y !== null && y !== undefined) setThresholdYellow(Number(y));
      } catch (e) {
        console.error(e);
      }
    }
    loadThresholds();
  }, []);

  const saveThresholds = async () => {
    try {
      await Promise.all([
        db.setSetting('threshold_red_days', thresholdRed),
        db.setSetting('threshold_yellow_days', thresholdYellow)
      ]);
      showToast('Caution alert thresholds saved!', 'success');
    } catch (e) {
      console.error(e);
      showToast('Failed to save thresholds', 'error');
    }
  };

  // Catalog tab sub-states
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
    defaultReminderLeadDays: 7
  });

  // Sync default GST rate when profile or editing index resets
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

    let updatedCatalog = [...catalog];
    const resolvedGst = catForm.gstPct !== null && catForm.gstPct !== undefined ? catForm.gstPct : (profile?.gstRate || 18);
    const finalItem: Product = {
      ...catForm,
      id: catForm.id || crypto.randomUUID(),
      gstPct: resolvedGst
    };

    if (catEditingIndex !== null) {
      updatedCatalog[catEditingIndex] = finalItem;
      showToast('Product updated!', 'success');
    } else {
      updatedCatalog.push(finalItem);
      showToast('Product added!', 'success');
    }

    onUpdateCatalog(updatedCatalog);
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
      defaultReminderLeadDays: 7
    });
  };

  const deleteCatalogItem = (index: number) => {
    const item = catalog[index];
    setConfirmModal({
      title: 'Delete Product',
      message: `Remove "${item?.name || 'this product'}" from the catalog? This cannot be undone.`,
      confirmLabel: 'Delete',
      variant: 'danger',
      onConfirm: () => {
        setConfirmModal(null);
        const updatedCatalog = catalog.filter((_, idx) => idx !== index);
        onUpdateCatalog(updatedCatalog);
        showToast('Product deleted.', 'success');
      },
    });
  };

  const editCatalogItem = (index: number) => {
    setCatEditingIndex(index);
    const item = catalog[index];
    setCatForm({
      id: item.id,
      name: item.name,
      hsn: item.hsn,
      rate: item.rate,
      category: item.category,
      gstPct: item.gstPct !== undefined && item.gstPct !== null ? item.gstPct : (profile?.gstRate || 18),
      unit: item.unit || 'PCS'
    });
  };

  // CSV Import/Export
  const exportCatalogToCSV = () => {
    if (catalog.length === 0) {
      showToast('Catalog is empty, nothing to export', 'error');
      return;
    }
    const headers = ['Product Name', 'HSN Code', 'Default Net Rate', 'Category', 'GST Rate (%)', 'Unit'];
    const rows = catalog.map((item) => [
      sanitizeCsvCell(item.name),
      sanitizeCsvCell(item.hsn),
      item.rate,
      sanitizeCsvCell(item.category),
      item.gstPct !== undefined && item.gstPct !== null ? item.gstPct : '',
      sanitizeCsvCell(item.unit || 'PCS'),
    ]);
    const csvContent = [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `catalog_export.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Catalog CSV exported!', 'success');
  };

  const importCatalogFromCSV = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const text = event.target?.result as string;
        const lines = text.split(/\r?\n/);
        if (lines.length <= 1) {
          showToast('CSV file is empty or invalid', 'error');
          return;
        }

        const newItems: Product[] = [];
        // Skip header line
        for (let i = 1; i < lines.length; i++) {
          const line = lines[i].trim();
          if (!line) continue;

          // Simple comma splitter supporting quotes
          const matches = line.match(/(".*?"|[^",\s]+)(?=\s*,|\s*$)/g) || line.split(',');
          if (matches.length >= 1) {
            const name = matches[0]?.replace(/^"|"$/g, '').trim() || '';
            const hsn = matches[1]?.replace(/^"|"$/g, '').trim() || '';
            const rateRaw = matches[2]?.replace(/^"|"$/g, '').trim() || '0';
            const rate = isNaN(parseFloat(rateRaw)) ? '0' : rateRaw;
            const category = matches[3]?.replace(/^"|"$/g, '').trim() || '';
            const gstPctRaw = matches[4]?.replace(/^"|"$/g, '').trim() || '';
            const gstPct = gstPctRaw === '' || isNaN(parseFloat(gstPctRaw)) ? (profile?.gstRate || 18) : parseFloat(gstPctRaw);
            const unit = matches[5]?.replace(/^"|"$/g, '').trim() || 'PCS';

            if (name) {
              newItems.push({ name, hsn, rate, category, gstPct, unit });
            }
          }
        }

        if (newItems.length > 0) {
          onUpdateCatalog([...catalog, ...newItems]);
          showToast(`Successfully imported ${newItems.length} products!`, 'success');
        } else {
          showToast('No valid products found in CSV', 'error');
        }
      } catch (err) {
        showToast('Error parsing CSV file', 'error');
      }
    };
    reader.readAsText(file);
    // Reset input
    e.target.value = '';
  };

  // Database Backup / Restore
  const exportFullBackup = async () => {
    try {
      showToast('Creating backup...', 'success');
      const data: Record<string, any> = {
        profiles: [...profiles],
        invoices: {},
        catalogs: {},
      };

      // Gather all data asynchronously from SQLite database
      for (const p of profiles) {
        data.invoices[p.id] = await db.getInvoices(p.id);
        data.catalogs[p.id] = await db.getCatalog(p.id);
      }

      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.setAttribute('href', url);
      const today = new Date().toISOString().split('T')[0];
      link.setAttribute('download', `CentraGST_Backup_${today}.json`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      showToast('Backup export complete!', 'success');
    } catch (err) {
      console.error('Backup failed:', err);
      showToast('Failed to create backup.', 'error');
    }
  };

  const importFullBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const data = JSON.parse(event.target?.result as string);

        // Validate backup structure before touching the live database
        if (!data || !Array.isArray(data.profiles)) {
          showToast('Invalid backup file: missing profiles array.', 'error');
          return;
        }
        const isValidProfile = (p: any) =>
          p &&
          typeof p.id === 'string' &&
          typeof p.name === 'string' &&
          typeof p.bizName === 'string';
        if (!data.profiles.every(isValidProfile)) {
          showToast('Invalid backup file: one or more profiles have missing required fields.', 'error');
          return;
        }

        setConfirmModal({
          title: 'Restore Database Backup',
          message: `WARNING: Restoring this backup will permanently overwrite all existing profiles, catalogs, and invoices (${data.profiles.length} profile(s) found in backup). This cannot be undone.`,
          confirmLabel: 'Restore Now',
          variant: 'danger',
          onConfirm: async () => {
            setConfirmModal(null);
            try {
              showToast('Restoring backup data...', 'success');

              // 1. Delete current profiles (cascade deletes catalog/invoices)
              const currentProfiles = await db.getProfiles();
              for (const p of currentProfiles) {
                await db.deleteProfile(p.id);
              }

              // 2. Restore profiles
              for (const p of data.profiles) {
                await db.upsertProfile(p.id, p);
              }

              // 3. Restore catalogs
              if (data.catalogs) {
                for (const [profileId, items] of Object.entries(data.catalogs)) {
                  if (Array.isArray(items)) {
                    for (const item of items) {
                      const itemId = item.id || crypto.randomUUID();
                      await db.upsertCatalogItem(itemId, profileId, { ...item, id: itemId });
                    }
                  }
                }
              }

              // 4. Restore invoices
              if (data.invoices) {
                for (const [profileId, list] of Object.entries(data.invoices)) {
                  if (Array.isArray(list)) {
                    for (const inv of list) {
                      await db.upsertInvoice(inv.id, profileId, inv);
                    }
                  }
                }
              }

              // 5. Set active profile
              if (data.profiles.length > 0) {
                await db.setSetting('active_profile', data.profiles[0].id);
              }

              showToast('Backup restored successfully! App is reloading...', 'success');
              setTimeout(() => {
                window.location.reload();
              }, 1500);
            } catch (err) {
              console.error('Backup restore failed:', err);
              showToast('Error restoring backup. Check the console for details.', 'error');
            }
          },
        });
      } catch (err) {
        console.error('Backup parse failed:', err);
        showToast('Error reading backup file. Make sure it is valid JSON.', 'error');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="main-layout" style={{ overflow: 'hidden' }}>
      {/* Settings Navigation Tabs */}
      <div className="settings-tab-bar" style={{ padding: '0 24px', background: 'var(--bg-panel)' }}>
        <button
          className={`settings-tab ${activeTab === 'profiles' ? 'active' : ''}`}
          onClick={() => setActiveTab('profiles')}
        >
          Business Profiles
        </button>
        <button
          className={`settings-tab ${activeTab === 'cautions' ? 'active' : ''}`}
          onClick={() => setActiveTab('cautions')}
        >
          Caution & Reminder Alerts
        </button>
        <button
          className={`settings-tab ${activeTab === 'backup' ? 'active' : ''}`}
          onClick={() => setActiveTab('backup')}
        >
          Backup & Restore
        </button>
      </div>

      <div className="content-area" style={{ overflowY: 'auto' }}>
        <div className="settings-layout">
          
          {/* TAB 1: Business Profiles */}
          {activeTab === 'profiles' && (
            <div>
              <div className="settings-card">
                <div className="settings-card-header">
                  <h3>Business Profiles</h3>
                  <button
                    className="btn btn-primary btn-sm"
                    onClick={() => {
                      setEditingProfile(undefined);
                      setShowProfileModal(true);
                    }}
                  >
                    <Plus size={14} /> Add Business
                  </button>
                </div>

                {profiles.map((p) => (
                  <div key={p.id} className="profile-row-item">
                    <div className="info">
                      <h4>{p.name}</h4>
                      <p>
                        {p.bizName} • GSTIN: {p.gstNo || 'Not Setup'}
                      </p>
                    </div>
                    <div className="history-actions">
                      <button
                        className="btn btn-ghost btn-sm"
                        onClick={() => {
                          setEditingProfile(p);
                          setShowProfileModal(true);
                        }}
                      >
                        <Edit2 size={12} /> Edit
                      </button>
                      {profiles.length > 1 && (
                        <button
                          className="btn btn-danger-ghost btn-sm"
                          onClick={() => {
                            setConfirmModal({
                              title: 'Delete Business Profile',
                              message: `Are you sure you want to delete the profile "${p.name}"? All invoices and catalog data linked to this profile will also be permanently deleted.`,
                              confirmLabel: 'Delete Profile',
                              variant: 'danger',
                              onConfirm: () => {
                                setConfirmModal(null);
                                onDeleteProfile(p.id);
                              },
                            });
                          }}
                        >
                          <Trash2 size={12} /> Delete
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 2: Product Catalog */}
          {false && (
            <div>
              {/* Product input / editing card */}
              <div className="settings-card">
                <div className="settings-card-header">
                  <h3>{catEditingIndex !== null ? 'Edit Catalog Product' : 'Add New Product'}</h3>
                </div>

                <div className="form-grid">
                  <div className="form-group">
                    <label className="form-label">Product Description / Name *</label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="e.g. Vision Luxe Glasses"
                      value={catForm.name}
                      onChange={(e) => setCatForm((f) => ({ ...f, name: e.target.value }))}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">{profile?.hsnLabel || 'HSN'} Code</label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder={`e.g. ${profile?.hsnLabel || 'HSN'}`}
                      value={catForm.hsn}
                      onChange={(e) => setCatForm((f) => ({ ...f, hsn: e.target.value }))}
                    />
                  </div>
                </div>

                <div className="form-grid">
                  <div className="form-group">
                    <label className="form-label">Default Price (Incl. Tax) (₹)</label>
                    <input
                      type="number"
                      className="form-input"
                      placeholder="e.g. 1500"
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
                      value={catForm.gstPct ?? profile?.gstRate ?? 18}
                      onChange={(e) => {
                        setCatForm((f) => ({ ...f, gstPct: Number(e.target.value) }));
                      }}
                    >
                      {profile?.gstRate !== 18 && profile?.gstRate !== 5 && (
                        <option value={profile?.gstRate}>{profile?.gstRate}% GST Slab</option>
                      )}
                      <option value="18">18% GST Slab</option>
                      <option value="5">5% GST Slab</option>
                    </select>
                  </div>
                  <div className="form-group">
                    <label className="form-label">Unit of Measurement (UOM)</label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="e.g. PCS, KG, BOX, MTR"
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
                        setCatForm({ name: '', hsn: '', rate: '', category: '', gstPct: profile?.gstRate || 18, unit: 'PCS' });
                      }}
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </div>

              {/* Product catalog lists */}
              <div className="settings-card">
                <div className="settings-card-header">
                  <h3>Catalog Items ({catalog.length})</h3>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button className="btn btn-ghost btn-sm" onClick={exportCatalogToCSV}>
                      <Download size={12} /> Export CSV
                    </button>
                    <label className="btn btn-ghost btn-sm" style={{ margin: 0 }}>
                      <Upload size={12} /> Import CSV
                      <input
                        type="file"
                        accept=".csv"
                        style={{ display: 'none' }}
                        onChange={importCatalogFromCSV}
                      />
                    </label>
                  </div>
                </div>

                {catalog.length === 0 ? (
                  <div className="empty-state">
                    <AlertTriangle size={32} />
                    <h4>No Products setup yet</h4>
                    <p>Add a product above or import from CSV catalog to speed up invoice inputs.</p>
                  </div>
                ) : (
                  <div className="catalog-grid">
                    {catalog.map((item, idx) => (
                      <div key={idx} className="catalog-row-item">
                        <div className="details">
                          <h4>{item.name}</h4>
                          <p>
                            {profile?.hsnLabel || 'HSN'}: {item.hsn || 'None'} • Rate: ₹{Number(item.rate || 0).toFixed(2)} (Incl. Tax) • GST: {item.gstPct !== undefined && item.gstPct !== null ? `${item.gstPct}%` : `${profile?.gstRate || 18}%`} • Unit: {item.unit || 'PCS'} • Category:{' '}
                            {item.category || 'General'}
                          </p>
                        </div>
                        <div className="history-actions">
                          <button
                            className="btn btn-primary btn-sm"
                            style={{ padding: '4px 8px', fontSize: '10px' }}
                            onClick={() => onAddToInvoice(item)}
                          >
                            + Invoice
                          </button>
                          <button className="btn btn-ghost btn-sm" onClick={() => editCatalogItem(idx)}>
                            <Edit2 size={12} />
                          </button>
                          <button
                            className="btn btn-danger-ghost btn-sm"
                            onClick={() => deleteCatalogItem(idx)}
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB: Caution & Reminder Alerts */}
          {activeTab === 'cautions' && (
            <div>
              <div className="settings-card">
                <div className="settings-card-header">
                  <h3>Recurring Caution & Alert Thresholds</h3>
                </div>

                <p style={{ fontSize: '13px', color: 'var(--color-text-muted)', marginBottom: '16px' }}>
                  Customize the in-app visual indicators for recurring lens purchases. These thresholds determine when orders turn Red (Critical) or Yellow (Caution) on your dashboard.
                </p>

                <div className="form-grid">
                  <div className="form-group">
                    <label className="form-label" style={{ color: '#ff6b6b', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span className="status-pill-dot" style={{ backgroundColor: '#ff6b6b' }} />
                      Critical Alert Threshold (Days)
                    </label>
                    <input
                      type="number"
                      className="form-input"
                      min="1"
                      value={thresholdRed}
                      onChange={(e) => setThresholdRed(Number(e.target.value))}
                    />
                    <span style={{ fontSize: '11px', color: 'var(--color-text-muted)', marginTop: '4px' }}>
                      Orders due within this many days (or overdue) will trigger a Critical Red status. Default: 3 days.
                    </span>
                  </div>

                  <div className="form-group">
                    <label className="form-label" style={{ color: '#fbbf24', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span className="status-pill-dot" style={{ backgroundColor: '#fbbf24' }} />
                      Caution Alert Threshold (Days)
                    </label>
                    <input
                      type="number"
                      className="form-input"
                      min="1"
                      value={thresholdYellow}
                      onChange={(e) => setThresholdYellow(Number(e.target.value))}
                    />
                    <span style={{ fontSize: '11px', color: 'var(--color-text-muted)', marginTop: '4px' }}>
                      Orders due within this window will display a Caution Yellow status. Default: 7 days.
                    </span>
                  </div>
                </div>

                <div style={{ marginTop: '20px' }}>
                  <button className="btn btn-primary btn-sm" onClick={saveThresholds}>
                    Save Threshold Settings
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: Backup & Restore */}
          {activeTab === 'backup' && (
            <div>
              <div className="settings-card">
                <div className="settings-card-header">
                  <h3>App Data Backup & Restore</h3>
                </div>

                <div style={{ display: 'flex', gap: '16px', alignItems: 'flex-start' }}>
                  <div style={{ color: 'var(--color-primary)', flexShrink: 0 }}>
                    <Shield size={40} />
                  </div>
                  <div>
                    <h4 style={{ color: 'white', fontSize: '13px', fontWeight: 600 }}>Local Backup Security</h4>
                    <p style={{ color: 'var(--color-text-muted)', fontSize: '12px', marginTop: '4px', lineHeight: '1.6' }}>
                      CentraGST lives entirely inside a secure offline local SQLite3 database. To prevent data loss
                      due to hardware failures or to sync your configuration to another computer, we recommend exporting standard 
                      database backups periodically.
                    </p>
                  </div>
                </div>

                <div className="divider" />

                <div style={{ display: 'flex', gap: '12px', marginTop: '16px' }}>
                  <button className="btn btn-primary" onClick={exportFullBackup}>
                    <Download size={14} /> Export Full JSON Backup
                  </button>

                  <label className="btn btn-ghost" style={{ margin: 0 }}>
                    <Upload size={14} /> Restore Database Backup
                    <input
                      type="file"
                      accept=".json"
                      style={{ display: 'none' }}
                      onChange={importFullBackup}
                    />
                  </label>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Profile Setup / Edit Modal */}
      {showProfileModal && (
        <div className="modal-overlay">
          <div className="modal-box">
            <div className="modal-header">
              <h3>{editingProfile ? 'Edit Business Profile' : 'Add Business Profile'}</h3>
            </div>
            <ProfileModal
              profile={editingProfile}
              onSave={(p) => {
                if (editingProfile) {
                  onUpdateProfile(p);
                } else {
                  onAddProfile(p);
                }
                setShowProfileModal(false);
              }}
              onCancel={() => setShowProfileModal(false)}
            />
          </div>
        </div>
      )}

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
