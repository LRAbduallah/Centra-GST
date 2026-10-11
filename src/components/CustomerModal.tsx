import React, { useState, useMemo } from 'react';
import { Customer, RxRecord } from '../types';
import { db } from '../db';
import { Search, UserPlus, Phone, X, AlertTriangle, Check, User } from 'lucide-react';

interface CustomerModalProps {
  isOpen: boolean;
  onClose: () => void;
  profileId: string;
  onSelectCustomer: (customer: Customer) => void;
  showToast: (msg: string, type?: 'success' | 'error') => void;
  initialQuery?: string;
  customers: Customer[];
  onCustomerCreatedOrUpdated?: (customer: Customer) => void;
}

export default function CustomerModal({
  isOpen,
  onClose,
  profileId,
  onSelectCustomer,
  showToast,
  initialQuery = '',
  customers,
  onCustomerCreatedOrUpdated
}: CustomerModalProps) {
  const [activeTab, setActiveTab] = useState<'browse' | 'create'>('browse');
  const [search, setSearch] = useState(initialQuery);
  const [showRxFields, setShowRxFields] = useState(false);

  // New Customer Form State
  const [form, setForm] = useState<{
    name: string;
    mobile: string;
    email: string;
    address: string;
    gstNo: string;
    rx: RxRecord;
  }>({
    name: initialQuery,
    mobile: '',
    email: '',
    address: '',
    gstNo: '',
    rx: {
      rightEye: { sph: '', cyl: '', axis: '', add: '', bc: '', dia: '' },
      leftEye: { sph: '', cyl: '', axis: '', add: '', bc: '', dia: '' },
      pupillaryDistance: '',
      notes: ''
    }
  });

  const filteredCustomers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.mobile.includes(q) ||
        (c.address && c.address.toLowerCase().includes(q))
    );
  }, [customers, search]);

  if (!isOpen) return null;

  const handleSaveAndSelect = async () => {
    if (!form.name.trim()) {
      showToast('Customer name is required', 'error');
      return;
    }
    if (!form.mobile.trim()) {
      showToast('Mobile number is required', 'error');
      return;
    }

    const newCustomerId = crypto.randomUUID();
    const newCustomer: Customer = {
      id: newCustomerId,
      profileId,
      name: form.name.trim().toUpperCase(),
      mobile: form.mobile.trim(),
      email: form.email.trim(),
      address: form.address.trim(),
      gstNo: form.gstNo.trim().toUpperCase(),
      defaultRx: form.rx,
      createdAt: Date.now(),
      updatedAt: Date.now()
    };

    try {
      await db.upsertCustomer(newCustomerId, profileId, newCustomer);
      showToast(`Created & selected ${newCustomer.name}`, 'success');
      if (onCustomerCreatedOrUpdated) {
        onCustomerCreatedOrUpdated(newCustomer);
      }
      onSelectCustomer(newCustomer);
      onClose();
    } catch (err) {
      console.error('Failed to create customer on the fly:', err);
      showToast('Error saving customer', 'error');
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose} style={{ zIndex: 1200 }}>
      <div
        className="modal-card"
        style={{ maxWidth: '680px', width: '100%', maxHeight: '85vh', display: 'flex', flexDirection: 'column' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <User size={18} style={{ color: 'var(--color-primary)' }} />
            <h3 style={{ margin: 0 }}>Customer Directory & Quick Create</h3>
          </div>
          <button className="btn-icon" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        {/* Sub-tab Navigation */}
        <div
          className="settings-tab-bar"
          style={{
            padding: '4px 16px',
            background: 'var(--bg-panel)',
            borderBottom: '1px solid var(--border-color)',
            marginBottom: 0
          }}
        >
          <button
            className={`settings-tab ${activeTab === 'browse' ? 'active' : ''}`}
            onClick={() => setActiveTab('browse')}
          >
            Select Existing Customer ({customers.length})
          </button>
          <button
            className={`settings-tab ${activeTab === 'create' ? 'active' : ''}`}
            onClick={() => {
              setActiveTab('create');
              if (!form.name && search) {
                setForm((prev) => ({ ...prev, name: search.toUpperCase() }));
              }
            }}
          >
            + Create New Customer
          </button>
        </div>

        {/* Modal Body */}
        <div className="modal-body" style={{ flex: 1, overflowY: 'auto', padding: '16px 20px' }}>
          {activeTab === 'browse' ? (
            <div>
              {/* Search Bar with Quick Switch */}
              <div style={{ display: 'flex', gap: '8px', marginBottom: '14px' }}>
                <div style={{ position: 'relative', flex: 1 }}>
                  <Search
                    size={14}
                    style={{ position: 'absolute', left: '10px', top: '10px', color: 'var(--color-text-muted)' }}
                  />
                  <input
                    type="text"
                    className="form-input"
                    style={{ paddingLeft: '32px' }}
                    placeholder="Search by customer name, mobile number, or address..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    autoFocus
                  />
                </div>
                <button
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    setActiveTab('create');
                    if (search) setForm((prev) => ({ ...prev, name: search.toUpperCase() }));
                  }}
                  style={{ display: 'flex', alignItems: 'center', gap: '6px', whiteSpace: 'nowrap' }}
                >
                  <UserPlus size={14} /> New Customer
                </button>
              </div>

              {/* List */}
              {filteredCustomers.length === 0 ? (
                <div className="empty-state" style={{ padding: '36px 16px', textAlign: 'center' }}>
                  <AlertTriangle size={32} style={{ opacity: 0.5, margin: '0 auto 8px' }} />
                  <h4 style={{ margin: '0 0 4px', fontSize: '14px' }}>No customers found</h4>
                  <p style={{ margin: '0 0 16px', fontSize: '12px', color: 'var(--color-text-muted)' }}>
                    No customer matches &ldquo;{search}&rdquo;. You can create them immediately.
                  </p>
                  <button
                    className="btn btn-primary btn-sm"
                    onClick={() => {
                      setActiveTab('create');
                      setForm((prev) => ({ ...prev, name: search.toUpperCase() }));
                    }}
                  >
                    + Create &ldquo;{search || 'New Customer'}&rdquo; Now
                  </button>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  {filteredCustomers.map((cust) => {
                    const od = cust.defaultRx?.rightEye;
                    const os = cust.defaultRx?.leftEye;
                    const rxSummary =
                      od?.sph || os?.sph
                        ? `R: ${od?.sph || '0.00'}${od?.cyl ? '/' + od.cyl : ''} • L: ${os?.sph || '0.00'}${os?.cyl ? '/' + os.cyl : ''}`
                        : null;

                    return (
                      <div
                        key={cust.id}
                        className="profile-row-item"
                        style={{
                          margin: 0,
                          cursor: 'pointer',
                          padding: '10px 14px',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          borderRadius: 'var(--radius-sm)',
                          border: '1px solid var(--border-color)',
                          background: 'var(--bg-card)',
                          transition: 'background var(--transition-fast)'
                        }}
                        onClick={() => {
                          onSelectCustomer(cust);
                          onClose();
                        }}
                      >
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                          <span style={{ fontWeight: 600, color: 'var(--color-text)', fontSize: '13px' }}>
                            {cust.name}
                          </span>
                          <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                            <span style={{ fontSize: '11px', color: 'var(--color-text-muted)', fontFamily: 'var(--font-mono)' }}>
                              {cust.mobile}
                            </span>
                            {cust.address && (
                              <span style={{ fontSize: '11px', color: 'var(--color-text-darker)' }}>
                                • {cust.address.length > 35 ? cust.address.slice(0, 35) + '...' : cust.address}
                              </span>
                            )}
                          </div>
                          {rxSummary && (
                            <div style={{ marginTop: '2px' }}>
                              <span className="rx-pill" style={{ fontSize: '10px' }}>
                                Rx: {rxSummary}
                              </span>
                            </div>
                          )}
                        </div>

                        <button
                          className="btn btn-primary btn-sm"
                          style={{ padding: '4px 10px', fontSize: '11px' }}
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectCustomer(cust);
                            onClose();
                          }}
                        >
                          Select
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            /* Create Customer On The Fly */
            <div>
              <div className="form-section-title">General Information</div>
              <div className="form-grid">
                <div className="form-group">
                  <label className="form-label">Customer Name *</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="e.g. RAHUL SHARMA"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value.toUpperCase() })}
                    autoFocus
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Mobile Number *</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="e.g. 9876543210"
                    value={form.mobile}
                    onChange={(e) => setForm({ ...form, mobile: e.target.value })}
                  />
                </div>
              </div>

              <div className="form-grid">
                <div className="form-group">
                  <label className="form-label">Email Address (Optional)</label>
                  <input
                    type="email"
                    className="form-input"
                    placeholder="customer@example.com"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Customer GSTIN (Optional)</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="15-character GSTIN"
                    maxLength={15}
                    value={form.gstNo}
                    onChange={(e) => setForm({ ...form, gstNo: e.target.value.toUpperCase() })}
                  />
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">Billing / Shipping Address</label>
                <textarea
                  className="form-input"
                  style={{ height: '54px', resize: 'none' }}
                  placeholder="Enter full address..."
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                />
              </div>

              {/* Collapsible Optical Prescription */}
              <div style={{ marginTop: '12px' }}>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  style={{ fontSize: '11px', padding: '4px 8px', color: 'var(--color-primary)' }}
                  onClick={() => setShowRxFields(!showRxFields)}
                >
                  {showRxFields ? '▼ Hide Optical Prescription (Rx)' : '▶ Add Optical Prescription (Rx)'}
                </button>

                {showRxFields && (
                  <div
                    style={{
                      marginTop: '8px',
                      padding: '12px',
                      background: 'rgba(255,255,255,0.02)',
                      borderRadius: 'var(--radius-sm)',
                      border: '1px solid var(--border-color)'
                    }}
                  >
                    <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--color-primary)', marginBottom: '4px' }}>
                      Right Eye (OD):
                    </div>
                    <div className="rx-fields-grid">
                      <input
                        type="text"
                        className="form-input"
                        placeholder="SPH"
                        value={form.rx.rightEye?.sph || ''}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            rx: { ...form.rx, rightEye: { ...form.rx.rightEye, sph: e.target.value } }
                          })
                        }
                      />
                      <input
                        type="text"
                        className="form-input"
                        placeholder="CYL"
                        value={form.rx.rightEye?.cyl || ''}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            rx: { ...form.rx, rightEye: { ...form.rx.rightEye, cyl: e.target.value } }
                          })
                        }
                      />
                      <input
                        type="text"
                        className="form-input"
                        placeholder="AXIS"
                        value={form.rx.rightEye?.axis || ''}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            rx: { ...form.rx, rightEye: { ...form.rx.rightEye, axis: e.target.value } }
                          })
                        }
                      />
                      <input
                        type="text"
                        className="form-input"
                        placeholder="ADD"
                        value={form.rx.rightEye?.add || ''}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            rx: { ...form.rx, rightEye: { ...form.rx.rightEye, add: e.target.value } }
                          })
                        }
                      />
                      <input
                        type="text"
                        className="form-input"
                        placeholder="BC"
                        value={form.rx.rightEye?.bc || ''}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            rx: { ...form.rx, rightEye: { ...form.rx.rightEye, bc: e.target.value } }
                          })
                        }
                      />
                      <input
                        type="text"
                        className="form-input"
                        placeholder="DIA"
                        value={form.rx.rightEye?.dia || ''}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            rx: { ...form.rx, rightEye: { ...form.rx.rightEye, dia: e.target.value } }
                          })
                        }
                      />
                    </div>

                    <div
                      style={{
                        fontSize: '11px',
                        fontWeight: 600,
                        color: 'var(--color-primary)',
                        marginTop: '10px',
                        marginBottom: '4px'
                      }}
                    >
                      Left Eye (OS):
                    </div>
                    <div className="rx-fields-grid">
                      <input
                        type="text"
                        className="form-input"
                        placeholder="SPH"
                        value={form.rx.leftEye?.sph || ''}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            rx: { ...form.rx, leftEye: { ...form.rx.leftEye, sph: e.target.value } }
                          })
                        }
                      />
                      <input
                        type="text"
                        className="form-input"
                        placeholder="CYL"
                        value={form.rx.leftEye?.cyl || ''}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            rx: { ...form.rx, leftEye: { ...form.rx.leftEye, cyl: e.target.value } }
                          })
                        }
                      />
                      <input
                        type="text"
                        className="form-input"
                        placeholder="AXIS"
                        value={form.rx.leftEye?.axis || ''}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            rx: { ...form.rx, leftEye: { ...form.rx.leftEye, axis: e.target.value } }
                          })
                        }
                      />
                      <input
                        type="text"
                        className="form-input"
                        placeholder="ADD"
                        value={form.rx.leftEye?.add || ''}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            rx: { ...form.rx, leftEye: { ...form.rx.leftEye, add: e.target.value } }
                          })
                        }
                      />
                      <input
                        type="text"
                        className="form-input"
                        placeholder="BC"
                        value={form.rx.leftEye?.bc || ''}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            rx: { ...form.rx, leftEye: { ...form.rx.leftEye, bc: e.target.value } }
                          })
                        }
                      />
                      <input
                        type="text"
                        className="form-input"
                        placeholder="DIA"
                        value={form.rx.leftEye?.dia || ''}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            rx: { ...form.rx, leftEye: { ...form.rx.leftEye, dia: e.target.value } }
                          })
                        }
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div
          className="modal-footer"
          style={{
            padding: '12px 20px',
            borderTop: '1px solid var(--border-color)',
            display: 'flex',
            justifyContent: 'flex-end',
            gap: '10px',
            background: 'var(--bg-panel)'
          }}
        >
          <button className="btn btn-ghost btn-sm" onClick={onClose}>
            Cancel
          </button>
          {activeTab === 'create' && (
            <button className="btn btn-primary btn-sm" onClick={handleSaveAndSelect}>
              Save & Select Customer
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
