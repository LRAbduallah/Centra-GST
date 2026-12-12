import React, { useState, useEffect, useMemo } from 'react';
import { Order, OrderType, Profile, RecurringCycle, CautionThresholdSettings, Customer, Product, RxRecord } from '../types';
import { db } from '../db';
import { 
  Plus, Search, Filter, RefreshCw, ChevronDown, ChevronRight, CheckCircle2, 
  Clock, XCircle, AlertTriangle, Calendar, FileText, ArrowRight, UserCheck, ShieldAlert, User, UserPlus, Trash2
} from 'lucide-react';
import ConfirmModal from './ConfirmModal';
import CustomerModal from './CustomerModal';

interface OrdersScreenProps {
  profile: Profile;
  showToast: (msg: string, type?: 'success' | 'error') => void;
  onNavigateToInvoice?: (customerData?: Partial<Customer>) => void;
}

export default function OrdersScreen({ profile, showToast, onNavigateToInvoice }: OrdersScreenProps) {
  const [activeTab, setActiveTab] = useState<'recurring' | 'spectacles' | 'service' | 'all'>('recurring');
  const [orders, setOrders] = useState<Order[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [catalog, setCatalog] = useState<Product[]>([]);
  const [search, setSearch] = useState('');
  const [filterIndicator, setFilterIndicator] = useState<'all' | 'red' | 'yellow' | 'green'>('all');
  const [expandedOrders, setExpandedOrders] = useState<Set<string>>(new Set());
  
  // Caution thresholds state
  const [thresholds, setThresholds] = useState<CautionThresholdSettings>({
    criticalRedDays: 3,
    cautionYellowDays: 7
  });

  // Modal State for New Standalone Order & Customer Picker
  const [isOrderModalOpen, setIsOrderModalOpen] = useState(false);
  const [isCustomerModalOpen, setIsCustomerModalOpen] = useState(false);
  const [cycleStartOrder, setCycleStartOrder] = useState<Order | null>(null);
  const [confirmModal, setConfirmModal] = useState<any>(null);

  // New Order Form
  const [orderForm, setOrderForm] = useState<{
    customerName: string;
    mobile: string;
    orderType: OrderType;
    purchaseDate: string;
    productName: string;
    boxQuantity: number;
    durationDays: number;
    reminderDays: number;
    rate: string;
    rx: RxRecord;
  }>({
    customerName: '',
    mobile: '',
    orderType: 'recurring',
    purchaseDate: new Date().toISOString().split('T')[0],
    productName: '',
    boxQuantity: 2,
    durationDays: 30,
    reminderDays: 7,
    rate: '0',
    rx: {
      rightEye: { sph: '', cyl: '', axis: '', add: '', bc: '', dia: '' },
      leftEye: { sph: '', cyl: '', axis: '', add: '', bc: '', dia: '' },
      pupillaryDistance: '',
      notes: ''
    }
  });

  const loadData = async () => {
    try {
      const [ordList, custList, catList, redSetting, yellowSetting] = await Promise.all([
        db.getOrders(profile.id),
        db.getCustomers(profile.id),
        db.getCatalog(profile.id),
        db.getSetting('threshold_red_days'),
        db.getSetting('threshold_yellow_days')
      ]);
      setOrders(ordList || []);
      setCustomers(custList || []);
      setCatalog(catList || []);
      if (redSetting !== null && redSetting !== undefined) {
        setThresholds(prev => ({ ...prev, criticalRedDays: Number(redSetting) }));
      }
      if (yellowSetting !== null && yellowSetting !== undefined) {
        setThresholds(prev => ({ ...prev, cautionYellowDays: Number(yellowSetting) }));
      }
    } catch (e) {
      console.error('Failed to load orders data:', e);
    }
  };

  useEffect(() => {
    loadData();
  }, [profile.id]);

  // Compute exhaustion date & reminder due date
  const computeCycleDates = (purchaseDateStr: string, boxQty: number, durationDays: number, reminderLeadDays: number) => {
    const pDate = new Date(purchaseDateStr);
    if (isNaN(pDate.getTime())) {
      return { exhaustionDate: purchaseDateStr, reminderDueDate: purchaseDateStr };
    }
    const totalDays = (boxQty || 1) * (durationDays || 30);
    const exDate = new Date(pDate.getTime() + totalDays * 24 * 60 * 60 * 1000);
    const remDate = new Date(exDate.getTime() - (reminderLeadDays || 7) * 24 * 60 * 60 * 1000);
    
    return {
      exhaustionDate: exDate.toISOString().split('T')[0],
      reminderDueDate: remDate.toISOString().split('T')[0]
    };
  };

  // Compute caution indicator for a cycle: 'red' | 'yellow' | 'green' | 'inactive'
  const getCycleIndicator = (cycle: RecurringCycle) => {
    if (cycle.status === 'reordered' || cycle.status === 'rejected') {
      return 'inactive';
    }
    if (!cycle.reminderDueDate) return 'green';

    const now = new Date();
    now.setHours(0, 0, 0, 0);
    const dueDate = new Date(cycle.reminderDueDate);
    dueDate.setHours(0, 0, 0, 0);

    const diffDays = Math.ceil((dueDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));

    if (diffDays <= thresholds.criticalRedDays) {
      return 'red';
    }
    if (diffDays <= thresholds.cautionYellowDays) {
      return 'yellow';
    }
    return 'green';
  };

  const getDaysDiffFromToday = (dateStr: string) => {
    if (!dateStr) return 0;
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    const target = new Date(dateStr);
    target.setHours(0, 0, 0, 0);
    return Math.ceil((target.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
  };

  // Get active cycle for an order
  const getActiveCycle = (order: Order): RecurringCycle | undefined => {
    if (!order.recurringMaster?.cycles || order.recurringMaster.cycles.length === 0) return undefined;
    return order.recurringMaster.cycles[order.recurringMaster.cycles.length - 1];
  };

  // Filter and Sort orders
  const sortedAndFilteredOrders = useMemo(() => {
    let list = [...orders];

    // Filter by Tab
    if (activeTab !== 'all') {
      list = list.filter(o => o.orderType === activeTab);
    }

    // Filter by Search Query
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter(o => 
        o.customerName.toLowerCase().includes(q) ||
        o.mobile.includes(q) ||
        o.orderNumber.toLowerCase().includes(q) ||
        (o.recurringMaster?.productName && o.recurringMaster.productName.toLowerCase().includes(q))
      );
    }

    // Filter by Indicator
    if (filterIndicator !== 'all') {
      list = list.filter(o => {
        const activeCycle = getActiveCycle(o);
        if (!activeCycle) return false;
        return getCycleIndicator(activeCycle) === filterIndicator;
      });
    }

    // Sort: Earliest reminder due date first (Overdue and Red alerts at the top)
    list.sort((a, b) => {
      const cycleA = getActiveCycle(a);
      const cycleB = getActiveCycle(b);
      const dueA = cycleA?.reminderDueDate || '9999-12-31';
      const dueB = cycleB?.reminderDueDate || '9999-12-31';
      return dueA.localeCompare(dueB);
    });

    return list;
  }, [orders, activeTab, search, filterIndicator, thresholds]);

  const toggleExpand = (orderId: string) => {
    setExpandedOrders(prev => {
      const next = new Set(prev);
      if (next.has(orderId)) {
        next.delete(orderId);
      } else {
        next.add(orderId);
      }
      return next;
    });
  };

  // Quick Action: Update Cycle Stage / Status
  const handleUpdateCycleStage = async (order: Order, cycleId: string, stage: 1 | 2 | 3 | 4) => {
    if (!order.recurringMaster) return;

    const updatedCycles = order.recurringMaster.cycles.map(c => {
      if (c.id === cycleId) {
        let status = c.status;
        if (stage === 1) status = 'pending';
        else if (stage === 2) status = 'reminded';
        else if (stage === 3) status = 'reordered';
        else if (stage === 4) status = 'rejected';

        return {
          ...c,
          reminderStage: stage,
          status,
          completedAt: stage === 3 ? Date.now() : c.completedAt
        };
      }
      return c;
    });

    const updatedOrder: Order = {
      ...order,
      recurringMaster: {
        ...order.recurringMaster,
        cycles: updatedCycles
      }
    };

    try {
      await db.upsertOrder(updatedOrder.id, profile.id, updatedOrder);
      const stageNames: Record<number, string> = {
        1: 'Pending',
        2: 'Reminded',
        3: 'Reordered',
        4: 'Rejected'
      };
      showToast(`Status updated: ${stageNames[stage] || 'Stage ' + stage}`, 'success');
      loadData();
    } catch (e) {
      console.error('Failed to update stage:', e);
      showToast('Unable to update order stage', 'error');
    }
  };

  const handleDeleteCycle = (order: Order, cycleId: string) => {
    if (!order.recurringMaster) return;
    const cycle = order.recurringMaster.cycles.find((item) => item.id === cycleId);
    if (!cycle) return;

    setConfirmModal({
      title: 'Delete Cycle',
      message: `Delete cycle #${cycle.cycleNumber} for ${order.customerName}? This cannot be undone.`,
      confirmLabel: 'Delete Cycle',
      variant: 'danger',
      onConfirm: async () => {
        setConfirmModal(null);
        const updatedCycles = order.recurringMaster!.cycles.filter((item) => item.id !== cycleId);
        const nextActiveCycleId = updatedCycles.some((item) => item.id === order.recurringMaster!.activeCycleId)
          ? order.recurringMaster!.activeCycleId
          : (updatedCycles[updatedCycles.length - 1]?.id || '');
        const updatedOrder: Order = {
          ...order,
          recurringMaster: {
            ...order.recurringMaster!,
            cycles: updatedCycles,
            activeCycleId: nextActiveCycleId
          }
        };

        try {
          await db.upsertOrder(updatedOrder.id, profile.id, updatedOrder);
          showToast(`Cycle #${cycle.cycleNumber} deleted`, 'success');
          loadData();
        } catch (e) {
          console.error('Failed to delete cycle:', e);
          showToast('Unable to delete cycle', 'error');
        }
      }
    });
  };

  // Action: Spawn Next Cycle under the Parent Order
  const handleStartNextCycle = async (order: Order, startMode: 'now' | 'after_end') => {
    if (!order.recurringMaster) return;
    setCycleStartOrder(null);
    const lastCycle = order.recurringMaster.cycles[order.recurringMaster.cycles.length - 1];
    const today = new Date().toISOString().split('T')[0];
    const startDate = startMode === 'after_end' && lastCycle?.exhaustionDate
      ? lastCycle.exhaustionDate
      : today;
    const boxQty = lastCycle ? lastCycle.boxQuantity : 2;
    const durationDays = lastCycle ? lastCycle.durationDays : 30;
    const reminderDays = lastCycle ? lastCycle.reminderDays : 7;
    const { exhaustionDate, reminderDueDate } = computeCycleDates(startDate, boxQty, durationDays, reminderDays);

    const newCycle: RecurringCycle = {
      id: crypto.randomUUID(),
      cycleNumber: Math.max(0, ...order.recurringMaster.cycles.map((cycle) => cycle.cycleNumber)) + 1,
      purchaseDate: startDate,
      boxQuantity: boxQty,
      durationDays,
      reminderDays,
      exhaustionDate,
      reminderDueDate,
      reminderStage: 1,
      status: 'pending'
    };

    const updatedOrder: Order = {
      ...order,
      recurringMaster: {
        ...order.recurringMaster,
        cycles: [...order.recurringMaster.cycles, newCycle],
        activeCycleId: newCycle.id
      }
    };

    try {
      await db.upsertOrder(updatedOrder.id, profile.id, updatedOrder);
      showToast(`Cycle #${newCycle.cycleNumber} scheduled for ${startDate}`, 'success');
      loadData();
    } catch (e) {
      console.error(e);
      showToast('Error starting new cycle', 'error');
    }
  };

  // Handle Product selection in new order modal
  const handleSelectProduct = (prodName: string) => {
    const prod = catalog.find(p => p.name === prodName);
    if (prod) {
      setOrderForm(prev => ({
        ...prev,
        productName: prod.name,
        rate: prod.rate || '0',
        boxQuantity: prod.defaultBoxQuantity || prev.boxQuantity,
        durationDays: prod.defaultDurationDays || prev.durationDays,
        reminderDays: prod.defaultReminderLeadDays || prev.reminderDays
      }));
    } else {
      setOrderForm(prev => ({ ...prev, productName: prodName }));
    }
  };

  // Autocomplete customer selection
  const handleSelectCustomer = (custName: string) => {
    const cust = customers.find(c => c.name.toLowerCase() === custName.toLowerCase() || c.mobile === custName);
    if (cust) {
      setOrderForm(prev => ({
        ...prev,
        customerName: cust.name,
        mobile: cust.mobile,
        rx: cust.defaultRx || prev.rx
      }));
    } else {
      setOrderForm(prev => ({ ...prev, customerName: custName }));
    }
  };

  // Save new standalone order
  const handleCreateOrder = async () => {
    if (!orderForm.customerName.trim()) {
      showToast('Customer name is required', 'error');
      return;
    }
    if (!orderForm.mobile.trim()) {
      showToast('Mobile number is required', 'error');
      return;
    }
    if (orderForm.orderType === 'recurring' && !orderForm.productName.trim()) {
      showToast('Product name is required for recurring orders', 'error');
      return;
    }

    const orderId = crypto.randomUUID();
    const orderNo = `ORD-${Date.now().toString().slice(-6)}`;

    // 1. Auto-create or update Customer record
    let existingCust = customers.find(c => c.mobile === orderForm.mobile.trim());
    const customerId = existingCust?.id || crypto.randomUUID();
    const customerData: Customer = {
      id: customerId,
      profileId: profile.id,
      name: orderForm.customerName.trim().toUpperCase(),
      mobile: orderForm.mobile.trim(),
      defaultRx: orderForm.rx,
      createdAt: existingCust?.createdAt || Date.now(),
      updatedAt: Date.now()
    };
    await db.upsertCustomer(customerId, profile.id, customerData);

    // 2. Prepare Recurring Cycles if applicable
    let recurringMaster = undefined;
    if (orderForm.orderType === 'recurring') {
      const { exhaustionDate, reminderDueDate } = computeCycleDates(
        orderForm.purchaseDate,
        orderForm.boxQuantity,
        orderForm.durationDays,
        orderForm.reminderDays
      );

      const firstCycle: RecurringCycle = {
        id: crypto.randomUUID(),
        cycleNumber: 1,
        purchaseDate: orderForm.purchaseDate,
        boxQuantity: orderForm.boxQuantity,
        durationDays: orderForm.durationDays,
        reminderDays: orderForm.reminderDays,
        exhaustionDate,
        reminderDueDate,
        reminderStage: 1,
        status: 'pending'
      };

      recurringMaster = {
        productName: orderForm.productName,
        cycles: [firstCycle],
        activeCycleId: firstCycle.id
      };
    }

    const newOrder: Order = {
      id: orderId,
      profileId: profile.id,
      orderNumber: orderNo,
      customerId,
      customerName: customerData.name,
      mobile: customerData.mobile,
      orderType: orderForm.orderType,
      initialOrderDate: orderForm.purchaseDate,
      items: [
        {
          id: crypto.randomUUID(),
          name: orderForm.productName || 'Optical Order',
          qty: orderForm.boxQuantity || 1,
          rate: Number(orderForm.rate) || 0,
          type: orderForm.orderType
        }
      ],
      rx: orderForm.rx,
      recurringMaster,
      totalAmount: (Number(orderForm.rate) || 0) * (orderForm.boxQuantity || 1),
      status: 'pending',
      createdAt: Date.now()
    };

    try {
      await db.upsertOrder(orderId, profile.id, newOrder);
      showToast('New order created successfully!', 'success');
      setIsOrderModalOpen(false);
      loadData();
    } catch (e) {
      console.error(e);
      showToast('Error creating order', 'error');
    }
  };

  return (
    <div className="orders-container">
      
      {/* Top Header Bar */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--bg-panel)', padding: '16px 20px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)' }}>
        <div>
          <h2 style={{ margin: 0, fontSize: '18px', fontWeight: 600, color: 'var(--color-text)' }}>
            Orders & Recurring Tracker
          </h2>
          <p style={{ margin: '4px 0 0', fontSize: '12px', color: 'var(--color-text-muted)' }}>
            Sorted by reminder due time (earliest alerts at top). Hierarchical cycle history for lenses.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '10px' }}>
          <button className="btn btn-primary btn-sm" onClick={() => setIsOrderModalOpen(true)} style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Plus size={15} /> Add New Order
          </button>
        </div>
      </div>

      {/* Navigation Sub-Tabs */}
      <div className="settings-tab-bar" style={{ padding: '0 8px', background: 'var(--bg-panel)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)', marginBottom: '0' }}>
        <button
          className={`settings-tab ${activeTab === 'recurring' ? 'active' : ''}`}
          onClick={() => setActiveTab('recurring')}
        >
          Recurring Cycles
        </button>
        <button
          className={`settings-tab ${activeTab === 'spectacles' ? 'active' : ''}`}
          onClick={() => setActiveTab('spectacles')}
        >
          Spectacles & Frames
        </button>
        <button
          className={`settings-tab ${activeTab === 'service' ? 'active' : ''}`}
          onClick={() => setActiveTab('service')}
        >
          Services & Consultations
        </button>
        <button
          className={`settings-tab ${activeTab === 'all' ? 'active' : ''}`}
          onClick={() => setActiveTab('all')}
        >
          All Orders
        </button>
      </div>

      {/* Filter and Urgency Badge Bar */}
      <div style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
        <div style={{ position: 'relative', flex: 1, minWidth: '240px' }}>
          <Search size={14} style={{ position: 'absolute', left: '10px', top: '10px', color: 'var(--color-text-muted)' }} />
          <input
            type="text"
            className="form-input"
            style={{ paddingLeft: '32px' }}
            placeholder="Search by customer, phone, order number, or product..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        {/* Indicator Badges Filter */}
        <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
          <span style={{ fontSize: '11px', fontWeight: 600, color: 'var(--color-text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px', marginRight: '4px' }}>
            Alert Filter:
          </span>
          <button
            className={`btn btn-sm ${filterIndicator === 'all' ? 'btn-primary' : 'btn-ghost'}`}
            style={{ padding: '4px 10px', fontSize: '11px' }}
            onClick={() => setFilterIndicator('all')}
          >
            All
          </button>
          <button
            className={`btn btn-sm ${filterIndicator === 'red' ? 'btn-primary' : 'btn-ghost'}`}
            style={{ padding: '4px 10px', fontSize: '11px' }}
            onClick={() => setFilterIndicator('red')}
          >
            <span className="status-pill red" style={{ padding: '0 4px', border: 'none', background: 'none' }}>
              <span className="status-pill-dot" /> Due &le; {thresholds.criticalRedDays}d
            </span>
          </button>
          <button
            className={`btn btn-sm ${filterIndicator === 'yellow' ? 'btn-primary' : 'btn-ghost'}`}
            style={{ padding: '4px 10px', fontSize: '11px' }}
            onClick={() => setFilterIndicator('yellow')}
          >
            <span className="status-pill yellow" style={{ padding: '0 4px', border: 'none', background: 'none' }}>
              <span className="status-pill-dot" /> Due &le; {thresholds.cautionYellowDays}d
            </span>
          </button>
          <button
            className={`btn btn-sm ${filterIndicator === 'green' ? 'btn-primary' : 'btn-ghost'}`}
            style={{ padding: '4px 10px', fontSize: '11px' }}
            onClick={() => setFilterIndicator('green')}
          >
            <span className="status-pill green" style={{ padding: '0 4px', border: 'none', background: 'none' }}>
              <span className="status-pill-dot" /> Safe
            </span>
          </button>
        </div>
      </div>

      {/* Main Table View */}
      <div className="table-card" style={{ flex: 1, overflowY: 'auto' }}>
        <table className="premium-table">
          <thead>
            <tr>
              <th style={{ width: '40px', textAlign: 'center' }}></th>
              <th style={{ width: '50px' }}>#</th>
              <th>Customer</th>
              <th>Contact</th>
              <th>Prescription (Rx)</th>
              <th>Product / Details</th>
              <th>Urgency Status</th>
              <th>Target Date</th>
              <th style={{ textAlign: 'right' }}>Action Stage</th>
            </tr>
          </thead>
          <tbody>
            {sortedAndFilteredOrders.length === 0 ? (
              <tr>
                <td colSpan={9} style={{ textAlign: 'center', padding: '48px 24px', color: 'var(--color-text-muted)' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
                    <Calendar size={28} style={{ opacity: 0.4 }} />
                    <span style={{ fontSize: '13px', fontWeight: 500 }}>No orders matching current criteria</span>
                  </div>
                </td>
              </tr>
            ) : (
              sortedAndFilteredOrders.map((order, idx) => {
                const isExpanded = expandedOrders.has(order.id);
                const activeCycle = getActiveCycle(order);
                const indicator = activeCycle ? getCycleIndicator(activeCycle) : 'inactive';
                const daysRemaining = activeCycle ? getDaysDiffFromToday(activeCycle.reminderDueDate) : 0;
                
                const od = order.rx?.rightEye;
                const os = order.rx?.leftEye;
                const rxSummary = od?.sph || os?.sph 
                  ? `R: ${od?.sph || '0.00'}${od?.cyl ? '/' + od.cyl : ''} • L: ${os?.sph || '0.00'}${os?.cyl ? '/' + os.cyl : ''}`
                  : '—';

                return (
                  <React.Fragment key={order.id}>
                    {/* Parent Row */}
                    <tr 
                      style={{ 
                        cursor: 'pointer',
                        borderLeft: indicator === 'red' ? '3px solid #ff6b6b' : indicator === 'yellow' ? '3px solid #fbbf24' : '3px solid transparent'
                      }}
                      onClick={() => toggleExpand(order.id)}
                    >
                      <td style={{ textAlign: 'center', color: 'var(--color-text-muted)' }}>
                        {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                      </td>
                      <td style={{ color: 'var(--color-text-muted)', fontFamily: 'var(--font-mono)' }}>
                        {String(idx + 1).padStart(2, '0')}
                      </td>
                      <td>
                        <div style={{ fontWeight: 600, color: 'var(--color-text)' }}>{order.customerName}</div>
                        <div style={{ fontSize: '11px', color: 'var(--color-text-muted)', fontFamily: 'var(--font-mono)' }}>{order.orderNumber}</div>
                      </td>
                      <td>
                        <div style={{ color: 'var(--color-text-muted)' }}>{order.mobile}</div>
                      </td>
                      <td>
                        <span className="rx-pill">
                          {rxSummary}
                        </span>
                      </td>
                      <td>
                        <div style={{ fontWeight: 500 }}>
                          {order.recurringMaster?.productName || order.items[0]?.name || 'Standard Order'}
                        </div>
                        {order.recurringMaster && (
                          <div style={{ fontSize: '11px', color: 'var(--color-text-muted)' }}>
                            {order.recurringMaster.cycles.length} cycle{order.recurringMaster.cycles.length === 1 ? '' : 's'} logged
                          </div>
                        )}
                      </td>
                      <td>
                        {indicator === 'red' && (
                          <span className="status-pill red">
                            <span className="status-pill-dot" />
                            {daysRemaining < 0 ? `Overdue (${Math.abs(daysRemaining)}d)` : `Due in ${daysRemaining}d`}
                          </span>
                        )}
                        {indicator === 'yellow' && (
                          <span className="status-pill yellow">
                            <span className="status-pill-dot" />
                            Due in {daysRemaining}d
                          </span>
                        )}
                        {indicator === 'green' && (
                          <span className="status-pill green">
                            <span className="status-pill-dot" />
                            Active ({daysRemaining}d left)
                          </span>
                        )}
                        {indicator === 'inactive' && (
                          <span className="status-pill neutral">
                            <span className="status-pill-dot" />
                            Completed
                          </span>
                        )}
                      </td>
                      <td>
                        <span style={{ fontFamily: 'var(--font-mono)', fontSize: '12px' }}>
                          {activeCycle?.reminderDueDate || '—'}
                        </span>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        {activeCycle ? (
                          <select
                            className="select-stage"
                            value={activeCycle.reminderStage}
                            onClick={(e) => e.stopPropagation()}
                            onChange={(e) => handleUpdateCycleStage(order, activeCycle.id, Number(e.target.value) as any)}
                          >
                            <option value="1">Stage 1: Pending</option>
                            <option value="2">Stage 2: Reminded</option>
                            <option value="3">Stage 3: Reordered</option>
                            <option value="4">Stage 4: Rejected</option>
                          </select>
                        ) : (
                          <span style={{ fontSize: '11px', color: 'var(--color-text-muted)' }}>Completed</span>
                        )}
                      </td>
                    </tr>

                    {/* Expandable Hierarchical Step View (Cycles) */}
                    {isExpanded && (
                      <tr>
                        <td colSpan={9} style={{ background: 'hsl(240, 10%, 5%)', padding: '16px 24px', borderBottom: '1px solid var(--border-color)' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                            <div style={{ fontWeight: 600, fontSize: '12px', color: 'var(--color-text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                              Recurring Cycles Timeline • {order.customerName}
                            </div>
                            {order.recurringMaster && (
                              <button
                                className="btn btn-ghost btn-sm"
                                style={{ fontSize: '11px', display: 'flex', alignItems: 'center', gap: '4px' }}
                                onClick={() => setCycleStartOrder(order)}
                              >
                                <Plus size={12} /> Add Next Cycle
                              </button>
                            )}
                          </div>

                          {order.recurringMaster?.cycles && order.recurringMaster.cycles.length > 0 ? (
                            <table className="premium-table" style={{ background: 'var(--bg-panel)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)', overflow: 'hidden' }}>
                              <thead>
                                <tr>
                                  <th style={{ width: '80px' }}>Cycle</th>
                                  <th>Purchase Date</th>
                                  <th>Quantity</th>
                                  <th>Wear Duration</th>
                                  <th>Exhaustion Date</th>
                                  <th>Reminder Date</th>
                                  <th>Cycle Status</th>
                                  <th style={{ textAlign: 'right' }}>Stage</th>
                                  <th style={{ width: '42px' }} />
                                </tr>
                              </thead>
                              <tbody>
                                {order.recurringMaster.cycles.map((cyc) => {
                                  return (
                                    <tr key={cyc.id}>
                                      <td style={{ fontWeight: 600, fontFamily: 'var(--font-mono)' }}>#{cyc.cycleNumber}</td>
                                      <td style={{ fontFamily: 'var(--font-mono)' }}>{cyc.purchaseDate}</td>
                                      <td>{cyc.boxQuantity} box(es)</td>
                                      <td>{cyc.durationDays} days</td>
                                      <td style={{ fontFamily: 'var(--font-mono)' }}>{cyc.exhaustionDate}</td>
                                      <td style={{ fontFamily: 'var(--font-mono)' }}>{cyc.reminderDueDate}</td>
                                      <td>
                                        {cyc.status === 'reordered' && (
                                          <span className="status-pill green">
                                            <span className="status-pill-dot" /> Reordered
                                          </span>
                                        )}
                                        {cyc.status === 'rejected' && (
                                          <span className="status-pill red">
                                            <span className="status-pill-dot" /> Rejected
                                          </span>
                                        )}
                                        {cyc.status === 'reminded' && (
                                          <span className="status-pill yellow">
                                            <span className="status-pill-dot" /> Reminded
                                          </span>
                                        )}
                                        {cyc.status === 'pending' && (
                                          <span className="status-pill neutral">
                                            <span className="status-pill-dot" /> Pending
                                          </span>
                                        )}
                                      </td>
                                      <td style={{ textAlign: 'right' }}>
                                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '6px' }}>
                                          <select
                                            className="select-stage"
                                            value={cyc.reminderStage}
                                            onChange={(e) => handleUpdateCycleStage(order, cyc.id, Number(e.target.value) as any)}
                                          >
                                            <option value="1">Stage 1: Pending</option>
                                            <option value="2">Stage 2: Reminded</option>
                                            <option value="3">Stage 3: Reordered</option>
                                            <option value="4">Stage 4: Rejected</option>
                                          </select>
                                        </div>
                                      </td>
                                      <td style={{ textAlign: 'right' }}>
                                        <button
                                          className="btn btn-ghost btn-sm"
                                          title="Delete cycle"
                                          aria-label={`Delete cycle ${cyc.cycleNumber}`}
                                          style={{ color: 'var(--color-danger)' }}
                                          onClick={() => handleDeleteCycle(order, cyc.id)}
                                        >
                                          <Trash2 size={13} />
                                        </button>
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          ) : (
                            <div style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>
                              Standard one-time transaction with no recurring cycles.
                            </div>
                          )}
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Modal: New Order Creation */}
      {isOrderModalOpen && (
        <div className="modal-backdrop">
          <div className="modal-card" style={{ maxWidth: '640px', width: '100%' }}>
            <div className="modal-header">
              <h3>Create Standalone Order</h3>
              <button className="btn-icon" onClick={() => setIsOrderModalOpen(false)}>✕</button>
            </div>

            <div className="modal-body" style={{ maxHeight: '70vh', overflowY: 'auto' }}>
              
              <div className="form-section-title">Order Information</div>
              <div className="form-grid">
                <div className="form-group">
                  <label className="form-label">Order Type *</label>
                  <select
                    className="form-input"
                    value={orderForm.orderType}
                    onChange={(e) => setOrderForm({ ...orderForm, orderType: e.target.value as any })}
                  >
                    <option value="recurring">Recurring Consumable (Lenses)</option>
                    <option value="spectacles">Spectacles & Frames</option>
                    <option value="service">Services & Consultations</option>
                    <option value="general">General Order</option>
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Purchase Date *</label>
                  <input
                    type="date"
                    className="form-input"
                    value={orderForm.purchaseDate}
                    onChange={(e) => setOrderForm({ ...orderForm, purchaseDate: e.target.value })}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '16px', marginBottom: '8px' }}>
                <div className="form-section-title" style={{ margin: 0 }}>Customer Information</div>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  style={{ fontSize: '11px', display: 'flex', alignItems: 'center', gap: '5px', color: 'var(--color-primary)' }}
                  onClick={() => setIsCustomerModalOpen(true)}
                >
                  <User size={13} /> Select / Create Customer
                </button>
              </div>
              {orderForm.customerName ? (
                <div className="selected-customer-summary">
                  <strong>{orderForm.customerName}</strong>
                  <span>{orderForm.mobile || 'No mobile number'}</span>
                </div>
              ) : (
                <div className="empty-customer-summary">Choose a saved customer or create a new one to continue.</div>
              )}

              {/* Product Details & Duration Presets */}
              <div className="form-section-title" style={{ marginTop: '16px' }}>Product & Schedule</div>
              <div className="form-grid">
                <div className="form-group">
                  <label className="form-label">Product Name *</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="e.g. Acuvue Oasys 6pk"
                    value={orderForm.productName}
                    onChange={(e) => handleSelectProduct(e.target.value)}
                    list="catalog-order-list"
                  />
                  <datalist id="catalog-order-list">
                    {catalog.map((c, i) => (
                      <option key={i} value={c.name} />
                    ))}
                  </datalist>
                </div>
                <div className="form-group">
                  <label className="form-label">Price / Rate (₹)</label>
                  <input
                    type="number"
                    className="form-input"
                    placeholder="0.00"
                    value={orderForm.rate}
                    onChange={(e) => setOrderForm({ ...orderForm, rate: e.target.value })}
                  />
                </div>
              </div>

              {orderForm.orderType === 'recurring' && (
                <div className="form-grid" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
                  <div className="form-group">
                    <label className="form-label">Box Quantity</label>
                    <input
                      type="number"
                      className="form-input"
                      min="1"
                      value={orderForm.boxQuantity}
                      onChange={(e) => setOrderForm({ ...orderForm, boxQuantity: Number(e.target.value) })}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Wear Days / Pair</label>
                    <input
                      type="number"
                      className="form-input"
                      min="1"
                      value={orderForm.durationDays}
                      onChange={(e) => setOrderForm({ ...orderForm, durationDays: Number(e.target.value) })}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Reminder Lead Days</label>
                    <input
                      type="number"
                      className="form-input"
                      min="1"
                      value={orderForm.reminderDays}
                      onChange={(e) => setOrderForm({ ...orderForm, reminderDays: Number(e.target.value) })}
                    />
                  </div>
                </div>
              )}

            </div>

            <div className="modal-footer">
              <button className="btn btn-ghost" onClick={() => setIsOrderModalOpen(false)}>Cancel</button>
              <button className="btn btn-primary" onClick={handleCreateOrder}>Create Order</button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Choose when the next recurring cycle begins */}
      {cycleStartOrder?.recurringMaster && (
        <div className="modal-backdrop" onClick={() => setCycleStartOrder(null)}>
          <div className="modal-card" style={{ maxWidth: '460px', width: '100%' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h3 style={{ margin: 0 }}>Start Next Cycle</h3>
                <div style={{ marginTop: '4px', fontSize: '11px', color: 'var(--color-text-muted)' }}>
                  {cycleStartOrder.customerName} · {cycleStartOrder.recurringMaster.productName}
                </div>
              </div>
              <button className="btn-icon" onClick={() => setCycleStartOrder(null)} aria-label="Close start cycle options">×</button>
            </div>
            <div className="modal-body">
              <p style={{ margin: '0 0 14px', fontSize: '12px', color: 'var(--color-text-muted)' }}>
                Choose when cycle #{Math.max(0, ...cycleStartOrder.recurringMaster.cycles.map((cycle) => cycle.cycleNumber)) + 1} should begin.
              </p>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <button className="btn btn-primary" onClick={() => handleStartNextCycle(cycleStartOrder, 'now')}>
                  <Calendar size={14} /> Start Now
                  <span style={{ display: 'block', fontSize: '10px', fontWeight: 400, marginTop: '3px' }}>
                    {new Date().toISOString().split('T')[0]}
                  </span>
                </button>
                <button className="btn btn-ghost" onClick={() => handleStartNextCycle(cycleStartOrder, 'after_end')}>
                  <ArrowRight size={14} /> After Current Cycle
                  <span style={{ display: 'block', fontSize: '10px', fontWeight: 400, marginTop: '3px' }}>
                    {cycleStartOrder.recurringMaster.cycles[cycleStartOrder.recurringMaster.cycles.length - 1]?.exhaustionDate || 'After it ends'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Customer Modal: Select or Create on the fly */}
      <CustomerModal
        isOpen={isCustomerModalOpen}
        onClose={() => setIsCustomerModalOpen(false)}
        profileId={profile.id}
        initialQuery={orderForm.customerName}
        customers={customers}
        showToast={showToast}
        onSelectCustomer={(cust) => {
          setOrderForm((prev) => ({
            ...prev,
            customerName: cust.name,
            mobile: cust.mobile,
            rx: cust.defaultRx || prev.rx
          }));
        }}
        onCustomerCreatedOrUpdated={(newCust) => {
          setCustomers((prev) => {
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
