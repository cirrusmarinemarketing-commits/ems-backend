import 'reflect-metadata';
import test from 'node:test';
import assert from 'node:assert/strict';
import { ProjectWorkOrdersController } from './project-work-orders.controller';

test('project Work Order retrieval checks requisition read permission and returns associated requisitions', async () => {
  const calls: unknown[][] = [];
  const workOrder = { id: 'wo-1', projectId: 'project-1' };
  const requisitions = [{ id: 'req-1', workOrderId: 'wo-1' }, { id: 'req-2', workOrderId: 'wo-1' }];
  const controller = new ProjectWorkOrdersController(
    { findOne: async () => workOrder } as never,
    {} as never,
    { findByWorkOrderId: async (id: string) => { calls.push(['findByWorkOrderId', id]); return requisitions; } } as never,
    { assertPermission: async (...args: unknown[]) => { calls.push(['assertPermission', ...args]); } } as never,
  );

  const result = await controller.findRequisitions('project-1', 'wo-1', { id: 'user-1' } as never);
  assert.deepEqual(result, requisitions);
  assert.deepEqual(calls, [
    ['assertPermission', 'user-1', 'requisitions.read'],
    ['findByWorkOrderId', 'wo-1'],
  ]);
});

test('project Work Order list adds batched Requisition headers only when requested', async () => {
  const workOrders = [{ id: 'wo-1' }, { id: 'wo-2' }];
  const rows = [
    { id: 'req-1', workOrderId: 'wo-1' },
    { id: 'req-2', workOrderId: 'wo-1' },
    { id: 'req-3', workOrderId: 'wo-2' },
  ];
  const permissionCalls: unknown[][] = [];
  const lookupCalls: unknown[][] = [];
  const controller = new ProjectWorkOrdersController(
    { findByProjectId: async () => workOrders } as never,
    { findOne: async () => ({ id: 'project-1' }) } as never,
    { findByWorkOrderIds: async (ids: string[]) => { lookupCalls.push([ids]); return rows; } } as never,
    { assertPermission: async (...args: unknown[]) => { permissionCalls.push(args); } } as never,
  );

  const plain = await controller.findAll('project-1');
  assert.deepEqual(plain, workOrders);
  assert.deepEqual(lookupCalls, []);
  assert.deepEqual(permissionCalls, []);

  const grouped = await controller.findAll('project-1', 'true', { id: 'reader-1' } as never);
  assert.deepEqual(grouped, [
    { id: 'wo-1', requisitions: [rows[0], rows[1]] },
    { id: 'wo-2', requisitions: [rows[2]] },
  ]);
  assert.deepEqual(lookupCalls, [[['wo-1', 'wo-2']]]);
  assert.deepEqual(permissionCalls, [['reader-1', 'requisitions.read']]);
});

