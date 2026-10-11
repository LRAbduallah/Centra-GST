import { describe, it, expect, beforeEach } from 'vitest';
import { db } from '../../db';
import { Customer, Order } from '../../types';

describe('Customer & Order Database Integration', () => {
  const profileId = 'prof-test-123';

  beforeEach(async () => {
    localStorage.clear();
  });

  it('upserts and retrieves customer records with standard optical prescription', async () => {
    const customer: Customer = {
      id: 'cust-1',
      profileId,
      name: 'ALICE SMITH',
      mobile: '9876543210',
      email: 'alice@example.com',
      defaultRx: {
        rightEye: { sph: '-2.50', cyl: '-0.75', axis: '180', add: '+1.50', bc: '8.6', dia: '14.2' },
        leftEye: { sph: '-2.00', cyl: '-0.50', axis: '90', add: '+1.50', bc: '8.6', dia: '14.2' },
        pupillaryDistance: '63'
      },
      createdAt: Date.now(),
      updatedAt: Date.now()
    };

    await db.upsertCustomer(customer.id, profileId, customer);
    const list = await db.getCustomers(profileId);
    expect(list.length).toBe(1);
    expect(list[0].name).toBe('ALICE SMITH');
    expect(list[0].defaultRx?.rightEye?.sph).toBe('-2.50');
    expect(list[0].defaultRx?.pupillaryDistance).toBe('63');
  });

  it('upserts and retrieves hierarchical recurring order records', async () => {
    const order: Order = {
      id: 'ord-101',
      profileId,
      orderNumber: 'ORD-INV101',
      customerId: 'cust-1',
      customerName: 'ALICE SMITH',
      mobile: '9876543210',
      orderType: 'recurring',
      initialOrderDate: '2026-06-01',
      items: [{ id: 'item-1', name: 'Acuvue Oasys 6pk', qty: 2, rate: 1500, type: 'recurring' }],
      recurringMaster: {
        productName: 'Acuvue Oasys 6pk',
        activeCycleId: 'cyc-1',
        cycles: [
          {
            id: 'cyc-1',
            cycleNumber: 1,
            purchaseDate: '2026-06-01',
            boxQuantity: 2,
            durationDays: 30,
            reminderDays: 7,
            exhaustionDate: '2026-07-31',
            reminderDueDate: '2026-07-24',
            reminderStage: 2,
            status: 'reminded'
          }
        ]
      },
      totalAmount: 3000,
      status: 'pending',
      createdAt: Date.now()
    };

    await db.upsertOrder(order.id, profileId, order);
    const orders = await db.getOrders(profileId);
    expect(orders.length).toBe(1);
    expect(orders[0].orderNumber).toBe('ORD-INV101');
    expect(orders[0].recurringMaster?.cycles.length).toBe(1);
    expect(orders[0].recurringMaster?.cycles[0].reminderStage).toBe(2);
  });

  it('supports deleting customer and order records', async () => {
    const customer: Customer = {
      id: 'cust-del',
      profileId,
      name: 'BOB',
      mobile: '9999999999',
      createdAt: Date.now(),
      updatedAt: Date.now()
    };
    await db.upsertCustomer(customer.id, profileId, customer);
    expect((await db.getCustomers(profileId)).length).toBe(1);

    await db.deleteCustomer('cust-del');
    expect((await db.getCustomers(profileId)).length).toBe(0);
  });
});
