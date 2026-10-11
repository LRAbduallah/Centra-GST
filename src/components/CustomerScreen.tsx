import React, { useState, useEffect, useMemo } from 'react';
import { Customer, Profile, RxRecord, Order, Invoice } from '../types';
import { db } from '../db';
import { Search, UserPlus, Phone, Calendar, FileText, Eye, Edit2, Trash2, X, ShoppingCart, Receipt, Package } from 'lucide-react';
import { calcTotals } from '../utils/calculations';
import ConfirmModal from './ConfirmModal';

interface CustomerScreenProps {
  profile: Profile;
  showToast: (msg: string, type?: 'success' | 'error') => void;
  onSelectCustomerForOrder?: (customer: Customer) => void;
}

export default function CustomerScreen({ profile, showToast, onSelectCustomerForOrder }: CustomerScreenProps) {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [search, setSearch] = useState('');
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [confirmModal, setConfirmModal] = useState<any>(null);

  // Form State
  const [form, setForm] = useState<{
    id?: string;
    name: string;
    mobile: string;
    email: string;
    address: string;
    gstNo: string;
    rx: RxRecord;
  }>({
    name: '',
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

  const loadCustomers = async () => {
    try {
      const [customerData, orderData, invoiceData] = await Promise.all([
        db.getCustomers(profile.id),
        db.getOrders(profile.id),
        db.getInvoices(profile.id)
      ]);
      setCustomers(customerData || []);
      setOrders(orderData || []);
      setInvoices(invoiceData || []);
    } catch (e) {
      console.error('Failed to load customers:', e);
    }
  };

  useEffect(() => {
    loadCustomers();
  }, [profile.id]);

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

  const selectedCustomerOrders = useMemo(() => {
    if (!selectedCustomer) return [];
    return orders.filter((order) =>
      order.customerId === selectedCustomer.id ||
      order.mobile === selectedCustomer.mobile ||
      order.customerName.trim().toLowerCase() === selectedCustomer.name.trim().toLowerCase()
    );
  }, [orders, selectedCustomer]);

  const selectedCustomerInvoices = useMemo(() => {
    if (!selectedCustomer) return [];
    return invoices.filter((invoice) =>
      invoice.mobile === selectedCustomer.mobile ||
      invoice.customerName.trim().toLowerCase() === selectedCustomer.name.trim().toLowerCase()
    );
  }, [invoices, selectedCustomer]);

  const customerFinance = useMemo(() => {
    const invoiceTotal = selectedCustomerInvoices.reduce((sum, invoice) =>
      sum + calcTotals(invoice.items || [], invoice.profileSnapshot || profile, invoice.discount || 0).grandTotal, 0
    );
    const orderTotal = selectedCustomerOrders.reduce((sum, order) => sum + (Number(order.totalAmount) || 0), 0);
    const standaloneOrderTotal = selectedCustomerOrders
      .filter((order) => !order.invoiceId)
      .reduce((sum, order) => sum + (Number(order.totalAmount) || 0), 0);

    return {
      invoiceTotal,
      orderTotal,
      purchaseTotal: invoiceTotal + standaloneOrderTotal,
      orderCount: selectedCustomerOrders.length,
      invoiceCount: selectedCustomerInvoices.length,
      cycleCount: selectedCustomerOrders.reduce((sum, order) => sum + (order.recurringMaster?.cycles.length || 0), 0)
    };
  }, [profile, selectedCustomerInvoices, selectedCustomerOrders]);

  const openNewCustomerModal = () => {
    setIsEditing(false);
    setForm({
      name: '',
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
    setIsModalOpen(true);
  };

  const openEditCustomerModal = (customer: Customer) => {
    setIsEditing(true);
    setForm({
      id: customer.id,
      name: customer.name,
      mobile: customer.mobile,
      email: customer.email || '',
      address: customer.address || '',
      gstNo: customer.gstNo || '',
      rx: {
        rightEye: {
          sph: customer.defaultRx?.rightEye?.sph || '',
          cyl: customer.defaultRx?.rightEye?.cyl || '',
          axis: customer.defaultRx?.rightEye?.axis || '',
          add: customer.defaultRx?.rightEye?.add || '',
          bc: customer.defaultRx?.rightEye?.bc || '',
          dia: customer.defaultRx?.rightEye?.dia || ''
        },
        leftEye: {
          sph: customer.defaultRx?.leftEye?.sph || '',
          cyl: customer.defaultRx?.leftEye?.cyl || '',
          axis: customer.defaultRx?.leftEye?.axis || '',
          add: customer.defaultRx?.leftEye?.add || '',
          bc: customer.defaultRx?.leftEye?.bc || '',
          dia: customer.defaultRx?.leftEye?.dia || ''
        },
        pupillaryDistance: customer.defaultRx?.pupillaryDistance || '',
        notes: customer.defaultRx?.notes || ''
      }
    });
    setIsModalOpen(true);
  };

  const handleSaveCustomer = async () => {
    if (!form.name.trim()) {
      showToast('Customer name is required', 'error');
      return;
    }
    if (!form.mobile.trim()) {
      showToast('Mobile number is required', 'error');
      return;
    }

    const customerId = form.id || crypto.randomUUID();
    const customerData: Customer = {
      id: customerId,
      profileId: profile.id,
      name: form.name.trim().toUpperCase(),
      mobile: form.mobile.trim(),
      email: form.email.trim(),
      address: form.address.trim(),
      gstNo: form.gstNo.trim().toUpperCase(),
      defaultRx: form.rx,
      createdAt: form.id ? (selectedCustomer?.createdAt || Date.now()) : Date.now(),
      updatedAt: Date.now()
    };

    try {
      await db.upsertCustomer(customerId, profile.id, customerData);
      showToast(form.id ? 'Customer updated' : 'Customer created', 'success');
      setIsModalOpen(false);
      loadCustomers();
      if (selectedCustomer?.id === customerId) {
        setSelectedCustomer(customerData);
      }
    } catch (e) {
      console.error(e);
      showToast('Error saving customer', 'error');
    }
  };

  const handleDeleteCustomer = (customer: Customer) => {
    setConfirmModal({
      title: 'Delete Customer',
      message: `Are you sure you want to delete customer "${customer.name}"? This action cannot be undone.`,
      confirmLabel: 'Delete',
      variant: 'danger',
      onConfirm: async () => {
        setConfirmModal(null);
        try {
          await db.deleteCustomer(customer.id);
          showToast('Customer deleted', 'success');
          if (selectedCustomer?.id === customer.id) {
            setSelectedCustomer(null);
          }
          loadCustomers();
        } catch (e) {
          console.error(e);
          showToast('Failed to delete customer', 'error');
        }
      }
    });
  };

  return (
    <div className="orders-container">
      {/* Header Bar */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--bg-panel)', padding: '16px 20px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)' }}>
        <div>
          <h2 style={{ margin: 0, fontSize: '18px', fontWeight: 600, color: 'var(--color-text)' }}>Customer Management</h2>
          <p style={{ margin: '4px 0 0', fontSize: '12px', color: 'var(--color-text-muted)' }}>
            Manage customer optical prescriptions (Rx), purchase records, and contacts.
          </p>
        </div>
        <button className="btn btn-primary btn-sm" onClick={openNewCustomerModal} style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <UserPlus size={15} /> Add Customer
        </button>
      </div>

      {/* Main Split Layout */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '16px', minHeight: '500px' }}>
        
        {/* Left Column: Customer Directory Table */}
        <div className="table-card" style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
          {/* Search bar */}
          <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--border-color)', display: 'flex', gap: '10px', alignItems: 'center', background: 'var(--bg-panel)' }}>
            <div style={{ position: 'relative', flex: 1 }}>
              <Search size={14} style={{ position: 'absolute', left: '10px', top: '10px', color: 'var(--color-text-muted)' }} />
              <input
                type="text"
                className="form-input"
                style={{ paddingLeft: '32px' }}
                placeholder="Search customers by name, phone number, address..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <span style={{ fontSize: '11px', color: 'var(--color-text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px', whiteSpace: 'nowrap' }}>
              Directory: <strong>{filteredCustomers.length}</strong>
            </span>
          </div>

          {/* Table */}
          <div style={{ overflowY: 'auto', flex: 1 }}>
            <table className="premium-table">
              <thead>
                <tr>
                  <th style={{ width: '25%' }}>Customer Name</th>
                  <th style={{ width: '20%' }}>Mobile Contact</th>
                  <th style={{ width: '35%' }}>Prescription Rx (OD / OS)</th>
                  <th style={{ width: '20%', textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredCustomers.length === 0 ? (
                  <tr>
                    <td colSpan={4} style={{ textAlign: 'center', padding: '48px 24px', color: 'var(--color-text-muted)' }}>
                      No customers found matching your search.
                    </td>
                  </tr>
                ) : (
                  filteredCustomers.map((c) => {
                    const isSelected = selectedCustomer?.id === c.id;
                    const od = c.defaultRx?.rightEye;
                    const os = c.defaultRx?.leftEye;
                    const rxSummary = od?.sph || os?.sph 
                      ? `R: ${od?.sph || '0.00'}${od?.cyl ? '/' + od.cyl : ''} • L: ${os?.sph || '0.00'}${os?.cyl ? '/' + os.cyl : ''}`
                      : 'None recorded';

                    return (
                      <tr
                        key={c.id}
                        style={{
                          cursor: 'pointer',
                          background: isSelected ? 'hsla(354, 70%, 45%, 0.08)' : undefined
                        }}
                        onClick={() => setSelectedCustomer(c)}
                      >
                        <td>
                          <div style={{ fontWeight: 600, color: 'var(--color-text)' }}>{c.name}</div>
                          {c.gstNo && <div style={{ fontSize: '10px', color: 'var(--color-text-muted)', fontFamily: 'var(--font-mono)' }}>GSTIN: {c.gstNo}</div>}
                        </td>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--color-text-muted)' }}>
                            <Phone size={12} style={{ opacity: 0.6 }} />
                            <span>{c.mobile || '—'}</span>
                          </div>
                        </td>
                        <td>
                          <span className="rx-pill">
                            {rxSummary}
                          </span>
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <div style={{ display: 'flex', gap: '6px', justifyContent: 'flex-end' }} onClick={(e) => e.stopPropagation()}>
                            <button
                              className="btn btn-ghost btn-sm"
                              title="View details"
                              onClick={() => setSelectedCustomer(c)}
                            >
                              <Eye size={13} />
                            </button>
                            <button
                              className="btn btn-ghost btn-sm"
                              title="Edit Customer"
                              onClick={() => openEditCustomerModal(c)}
                            >
                              <Edit2 size={13} />
                            </button>
                            <button
                              className="btn btn-ghost btn-sm"
                              title="Delete Customer"
                              style={{ color: 'var(--color-danger)' }}
                              onClick={() => handleDeleteCustomer(c)}
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Popup: Selected Customer Details, Purchases & Rx */}
        {selectedCustomer && (
          <div className="modal-backdrop" onClick={() => setSelectedCustomer(null)}>
            <div
              className="modal-card customer-profile-modal"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="modal-header">
                <h3 style={{ margin: 0 }}>Customer Profile</h3>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button className="btn btn-ghost btn-sm" onClick={() => openEditCustomerModal(selectedCustomer)}>
                    <Edit2 size={13} /> Edit
                  </button>
                  <button className="btn-icon" onClick={() => setSelectedCustomer(null)} aria-label="Close customer profile">
                    <X size={14} />
                  </button>
                </div>
              </div>

              <div className="modal-body" style={{ maxHeight: '78vh', display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div>
                <div style={{ fontSize: '18px', fontWeight: 700, color: 'var(--color-text)' }}>{selectedCustomer.name}</div>
                <div style={{ fontSize: '13px', color: 'var(--color-text-muted)', marginTop: '2px' }}>
                  Mobile: <strong>{selectedCustomer.mobile}</strong>
                </div>
                {selectedCustomer.email && (
                  <div style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>Email: {selectedCustomer.email}</div>
                )}
                {selectedCustomer.address && (
                  <div style={{ fontSize: '12px', color: 'var(--color-text-muted)', marginTop: '4px' }}>
                    Address: {selectedCustomer.address}
                  </div>
                )}
                {selectedCustomer.gstNo && (
                  <div style={{ fontSize: '12px', color: 'var(--color-text-muted)', marginTop: '2px' }}>
                    GSTIN: {selectedCustomer.gstNo}
                  </div>
                )}
              </div>

              {/* Purchase overview */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '8px' }}>
                <div className="customer-stat-card">
                  <span><Receipt size={13} /> Total Purchases</span>
                  <strong>₹{customerFinance.purchaseTotal.toLocaleString('en-IN')}</strong>
                </div>
                <div className="customer-stat-card">
                  <span><ShoppingCart size={13} /> Orders</span>
                  <strong>{customerFinance.orderCount}</strong>
                </div>
                <div className="customer-stat-card">
                  <span><FileText size={13} /> Invoices</span>
                  <strong>{customerFinance.invoiceCount}</strong>
                </div>
                <div className="customer-stat-card">
                  <span><Package size={13} /> Rx Cycles</span>
                  <strong>{customerFinance.cycleCount}</strong>
                </div>
              </div>

              {/* Purchase history */}
              <div style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-sm)', padding: '12px' }}>
                <div style={{ fontWeight: 600, fontSize: '13px', marginBottom: '10px', color: 'var(--color-text)' }}>
                  Order Purchase History
                </div>
                {selectedCustomerOrders.length === 0 ? (
                  <div style={{ fontSize: '11px', color: 'var(--color-text-muted)' }}>No orders recorded yet.</div>
                ) : (
                  <div style={{ overflowX: 'auto' }}>
                    <table className="premium-table customer-history-table">
                      <thead>
                        <tr>
                          <th>Type</th>
                          <th>Reference</th>
                          <th>Date</th>
                          <th>Items / Details</th>
                          <th>Status</th>
                          <th style={{ textAlign: 'right' }}>Amount</th>
                        </tr>
                      </thead>
                      <tbody>
                        {selectedCustomerOrders.map((order) => (
                          <tr key={`order-${order.id}`}>
                            <td><span className="history-type-pill order">Order</span></td>
                            <td style={{ fontFamily: 'var(--font-mono)' }}>{order.orderNumber || '—'}</td>
                            <td style={{ whiteSpace: 'nowrap' }}>{order.initialOrderDate}</td>
                            <td>{order.items?.map((item) => `${item.name} ×${item.qty}`).join(', ') || 'No items'}{order.recurringMaster ? ` · ${order.recurringMaster.cycles.length} cycle(s)` : ''}</td>
                            <td>{order.status}</td>
                            <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>₹{(Number(order.totalAmount) || 0).toLocaleString('en-IN')}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Optical Prescription Details */}
              <div style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-sm)', padding: '12px' }}>
                <div style={{ fontWeight: 600, fontSize: '13px', marginBottom: '10px', color: 'var(--color-text)' }}>
                  Standard Optical Prescription (Rx)
                </div>
                
                <table style={{ width: '100%', fontSize: '11px', textAlign: 'center', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr style={{ background: 'rgba(0,0,0,0.2)', borderBottom: '1px solid var(--border-color)' }}>
                      <th style={{ padding: '6px', textAlign: 'left' }}>Eye</th>
                      <th style={{ padding: '6px' }}>SPH</th>
                      <th style={{ padding: '6px' }}>CYL</th>
                      <th style={{ padding: '6px' }}>AXIS</th>
                      <th style={{ padding: '6px' }}>ADD</th>
                      <th style={{ padding: '6px' }}>BC</th>
                      <th style={{ padding: '6px' }}>DIA</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                      <td style={{ padding: '6px', textAlign: 'left', fontWeight: 600 }}>OD (Right)</td>
                      <td style={{ padding: '6px' }}>{selectedCustomer.defaultRx?.rightEye?.sph || '—'}</td>
                      <td style={{ padding: '6px' }}>{selectedCustomer.defaultRx?.rightEye?.cyl || '—'}</td>
                      <td style={{ padding: '6px' }}>{selectedCustomer.defaultRx?.rightEye?.axis || '—'}</td>
                      <td style={{ padding: '6px' }}>{selectedCustomer.defaultRx?.rightEye?.add || '—'}</td>
                      <td style={{ padding: '6px' }}>{selectedCustomer.defaultRx?.rightEye?.bc || '—'}</td>
                      <td style={{ padding: '6px' }}>{selectedCustomer.defaultRx?.rightEye?.dia || '—'}</td>
                    </tr>
                    <tr>
                      <td style={{ padding: '6px', textAlign: 'left', fontWeight: 600 }}>OS (Left)</td>
                      <td style={{ padding: '6px' }}>{selectedCustomer.defaultRx?.leftEye?.sph || '—'}</td>
                      <td style={{ padding: '6px' }}>{selectedCustomer.defaultRx?.leftEye?.cyl || '—'}</td>
                      <td style={{ padding: '6px' }}>{selectedCustomer.defaultRx?.leftEye?.axis || '—'}</td>
                      <td style={{ padding: '6px' }}>{selectedCustomer.defaultRx?.leftEye?.add || '—'}</td>
                      <td style={{ padding: '6px' }}>{selectedCustomer.defaultRx?.leftEye?.bc || '—'}</td>
                      <td style={{ padding: '6px' }}>{selectedCustomer.defaultRx?.leftEye?.dia || '—'}</td>
                    </tr>
                  </tbody>
                </table>

                {selectedCustomer.defaultRx?.pupillaryDistance && (
                  <div style={{ marginTop: '8px', fontSize: '11px', color: 'var(--color-text-muted)' }}>
                    Pupillary Distance (PD): <strong>{selectedCustomer.defaultRx.pupillaryDistance} mm</strong>
                  </div>
                )}
                {selectedCustomer.defaultRx?.notes && (
                  <div style={{ marginTop: '4px', fontSize: '11px', color: 'var(--color-text-muted)' }}>
                    Notes: {selectedCustomer.defaultRx.notes}
                  </div>
                )}
              </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Customer Create/Edit Modal */}
      {isModalOpen && (
        <div className="modal-backdrop">
          <div className="modal-card" style={{ maxWidth: '640px', width: '100%' }}>
            <div className="modal-header">
              <h3>{isEditing ? 'Edit Customer' : 'Add New Customer'}</h3>
              <button className="btn-icon" onClick={() => setIsModalOpen(false)}>
                <X size={16} />
              </button>
            </div>

            <div className="modal-body" style={{ maxHeight: '70vh', overflowY: 'auto' }}>
              {/* Basic Contact Info */}
              <div className="form-section-title">General Information</div>
              <div className="form-grid">
                <div className="form-group">
                  <label className="form-label">Customer Name *</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="e.g. JOHN DOE"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value.toUpperCase() })}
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
                  <label className="form-label">Email Address</label>
                  <input
                    type="email"
                    className="form-input"
                    placeholder="e.g. customer@example.com"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">GSTIN (Optional)</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="e.g. 29AAAAA0000A1Z5"
                    value={form.gstNo}
                    onChange={(e) => setForm({ ...form, gstNo: e.target.value.toUpperCase() })}
                  />
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">Address</label>
                <textarea
                  className="form-input"
                  rows={2}
                  placeholder="Customer address..."
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                />
              </div>

              {/* Optical Prescription (Standard Format) */}
              <div className="form-section-title" style={{ marginTop: '20px' }}>Standard Prescription (Rx)</div>
              
              <div style={{ marginBottom: '10px' }}>
                <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--color-primary)' }}>Right Eye (OD):</span>
                <div className="rx-fields-grid" style={{ gap: '6px', marginTop: '4px' }}>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="SPH"
                    value={form.rx.rightEye?.sph || ''}
                    onChange={(e) => setForm({
                      ...form,
                      rx: { ...form.rx, rightEye: { ...form.rx.rightEye, sph: e.target.value } }
                    })}
                  />
                  <input
                    type="text"
                    className="form-input"
                    placeholder="CYL"
                    value={form.rx.rightEye?.cyl || ''}
                    onChange={(e) => setForm({
                      ...form,
                      rx: { ...form.rx, rightEye: { ...form.rx.rightEye, cyl: e.target.value } }
                    })}
                  />
                  <input
                    type="text"
                    className="form-input"
                    placeholder="AXIS"
                    value={form.rx.rightEye?.axis || ''}
                    onChange={(e) => setForm({
                      ...form,
                      rx: { ...form.rx, rightEye: { ...form.rx.rightEye, axis: e.target.value } }
                    })}
                  />
                  <input
                    type="text"
                    className="form-input"
                    placeholder="ADD"
                    value={form.rx.rightEye?.add || ''}
                    onChange={(e) => setForm({
                      ...form,
                      rx: { ...form.rx, rightEye: { ...form.rx.rightEye, add: e.target.value } }
                    })}
                  />
                  <input
                    type="text"
                    className="form-input"
                    placeholder="BC"
                    value={form.rx.rightEye?.bc || ''}
                    onChange={(e) => setForm({
                      ...form,
                      rx: { ...form.rx, rightEye: { ...form.rx.rightEye, bc: e.target.value } }
                    })}
                  />
                  <input
                    type="text"
                    className="form-input"
                    placeholder="DIA"
                    value={form.rx.rightEye?.dia || ''}
                    onChange={(e) => setForm({
                      ...form,
                      rx: { ...form.rx, rightEye: { ...form.rx.rightEye, dia: e.target.value } }
                    })}
                  />
                </div>
              </div>

              <div style={{ marginBottom: '10px' }}>
                <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--color-primary)' }}>Left Eye (OS):</span>
                <div className="rx-fields-grid" style={{ gap: '6px', marginTop: '4px' }}>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="SPH"
                    value={form.rx.leftEye?.sph || ''}
                    onChange={(e) => setForm({
                      ...form,
                      rx: { ...form.rx, leftEye: { ...form.rx.leftEye, sph: e.target.value } }
                    })}
                  />
                  <input
                    type="text"
                    className="form-input"
                    placeholder="CYL"
                    value={form.rx.leftEye?.cyl || ''}
                    onChange={(e) => setForm({
                      ...form,
                      rx: { ...form.rx, leftEye: { ...form.rx.leftEye, cyl: e.target.value } }
                    })}
                  />
                  <input
                    type="text"
                    className="form-input"
                    placeholder="AXIS"
                    value={form.rx.leftEye?.axis || ''}
                    onChange={(e) => setForm({
                      ...form,
                      rx: { ...form.rx, leftEye: { ...form.rx.leftEye, axis: e.target.value } }
                    })}
                  />
                  <input
                    type="text"
                    className="form-input"
                    placeholder="ADD"
                    value={form.rx.leftEye?.add || ''}
                    onChange={(e) => setForm({
                      ...form,
                      rx: { ...form.rx, leftEye: { ...form.rx.leftEye, add: e.target.value } }
                    })}
                  />
                  <input
                    type="text"
                    className="form-input"
                    placeholder="BC"
                    value={form.rx.leftEye?.bc || ''}
                    onChange={(e) => setForm({
                      ...form,
                      rx: { ...form.rx, leftEye: { ...form.rx.leftEye, bc: e.target.value } }
                    })}
                  />
                  <input
                    type="text"
                    className="form-input"
                    placeholder="DIA"
                    value={form.rx.leftEye?.dia || ''}
                    onChange={(e) => setForm({
                      ...form,
                      rx: { ...form.rx, leftEye: { ...form.rx.leftEye, dia: e.target.value } }
                    })}
                  />
                </div>
              </div>

              <div className="form-grid">
                <div className="form-group">
                  <label className="form-label">Pupillary Distance (PD) in mm</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="e.g. 62"
                    value={form.rx.pupillaryDistance || ''}
                    onChange={(e) => setForm({
                      ...form,
                      rx: { ...form.rx, pupillaryDistance: e.target.value }
                    })}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Prescription Notes</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="e.g. Toric lenses, progressive"
                    value={form.rx.notes || ''}
                    onChange={(e) => setForm({
                      ...form,
                      rx: { ...form.rx, notes: e.target.value }
                    })}
                  />
                </div>
              </div>

            </div>

            <div className="modal-footer">
              <button className="btn btn-ghost" onClick={() => setIsModalOpen(false)}>
                Cancel
              </button>
              <button className="btn btn-primary" onClick={handleSaveCustomer}>
                {isEditing ? 'Update Customer' : 'Save Customer'}
              </button>
            </div>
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
