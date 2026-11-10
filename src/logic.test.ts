import { describe, expect, it } from 'vitest';
import { normalizePayload, setupPayloadSchema } from '@shared/setupSchema';
import { templatePayload } from '@/features/setup/templates';
import { displayStatus, isAssignedTo, isOverdue } from '@/features/tasks/api';
import { safeNext } from '@/features/auth/AuthPages';
import { toCsv } from '@/lib/csv';
import { errorMessage } from '@/lib/errors';
import { todayIn } from '@/lib/format';

describe('task logic', () => {
  const me = { userId: 'u1', positionId: 'p1', role: 'employee' as const };
  const base = { assign_user_id: null, assign_position_id: null, assign_role: null };

  it('assignment mirrors SQL task_assignees', () => {
    expect(isAssignedTo(base, me)).toBe(true); // everyone
    expect(isAssignedTo({ ...base, assign_user_id: 'u1' }, me)).toBe(true);
    expect(isAssignedTo({ ...base, assign_user_id: 'u2' }, me)).toBe(false);
    expect(isAssignedTo({ ...base, assign_position_id: 'p1' }, me)).toBe(true);
    expect(isAssignedTo({ ...base, assign_position_id: 'p2' }, me)).toBe(false);
    expect(isAssignedTo({ ...base, assign_role: 'manager' }, me)).toBe(false);
    // explicit user wins over position
    expect(isAssignedTo({ ...base, assign_user_id: 'u2', assign_position_id: 'p1' }, me)).toBe(false);
  });

  it('overdue is computed, never stored', () => {
    const now = Date.parse('2026-11-08T12:00:00Z');
    expect(isOverdue({ due_at: '2026-11-08T11:00:00Z', status: 'pending' }, now)).toBe(true);
    expect(isOverdue({ due_at: '2026-11-08T11:00:00Z', status: 'done' }, now)).toBe(false);
    expect(isOverdue({ due_at: '2026-11-08T11:00:00Z', status: 'awaiting_approval' }, now)).toBe(false);
    expect(isOverdue({ due_at: null, status: 'pending' }, now)).toBe(false);
    expect(displayStatus({ due_at: '2026-11-08T13:00:00Z', status: 'in_progress' }, now)).toBe('in_progress');
  });
});

describe('setup schema', () => {
  it.each(['cafe', 'restaurant', 'bakery', 'other'] as const)('built-in template %s is valid', (kind) => {
    expect(setupPayloadSchema.safeParse(templatePayload(kind)).success).toBe(true);
  });

  it('rejects malformed AI output', () => {
    const bad = { ...templatePayload('cafe'), checklists: [{ name: '', day_part: 'night', items: [] }] };
    expect(setupPayloadSchema.safeParse(bad).success).toBe(false);
    expect(setupPayloadSchema.safeParse({ positions: 'x' }).success).toBe(false);
    const badTime = templatePayload('cafe');
    badTime.checklists[0].items[0].due_time = '25:99';
    expect(setupPayloadSchema.safeParse(badTime).success).toBe(false);
  });

  it('drops references to unknown positions', () => {
    const p = setupPayloadSchema.parse(templatePayload('cafe'));
    p.checklists[0].items[0].position = 'Neexistuje';
    expect(normalizePayload(p).checklists[0].items[0].position).toBeNull();
  });
});

describe('utilities', () => {
  it('csv escapes and blocks formula injection', () => {
    expect(toCsv([['a,b', 'x"y', '=SUM(A1)', null, 3]])).toBe('"a,b","x""y",\'=SUM(A1),,3');
  });
  it('maps DB error codes to Slovak', () => {
    expect(errorMessage({ message: 'photo_required' })).toMatch(/fotku/);
    expect(errorMessage({ message: 'field_required:teplota' })).toMatch(/teplota/);
    expect(errorMessage({ message: 'Invalid login credentials' })).toMatch(/heslo/);
    expect(errorMessage({ message: 'something weird' })).toMatch(/pokazilo/);
  });
  it('safeNext only allows same-origin paths', () => {
    expect(safeNext('/pozvanka/abc')).toBe('/pozvanka/abc');
    expect(safeNext('//evil.com')).toBe('/');
    expect(safeNext('https://evil.com')).toBe('/');
    expect(safeNext(null)).toBe('/');
  });
  it('todayIn respects the location time zone', () => {
    const d = new Date('2026-11-08T23:30:00Z');
    expect(todayIn('Europe/Bratislava', d)).toBe('2026-11-09');
    expect(todayIn('UTC', d)).toBe('2026-11-08');
  });
});

describe('uuid fallback (plain http, no crypto.randomUUID)', () => {
  it('produces RFC 4122 v4 ids', async () => {
    const { uuid } = await import('@/lib/uuid');
    const original = crypto.randomUUID;
    Object.defineProperty(crypto, 'randomUUID', { value: undefined, configurable: true });
    try {
      const ids = new Set(Array.from({ length: 200 }, () => uuid()));
      expect(ids.size).toBe(200);
      for (const id of ids) expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    } finally {
      Object.defineProperty(crypto, 'randomUUID', { value: original, configurable: true });
    }
  });
});
