/**
 * End-to-end business scenario against a real local Supabase (Postgres + Auth + RLS).
 * Run: `npx supabase start` then `npm run test:integration`.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { must, newUser, randomUUID, signIn, type Client } from './helpers';
import { templatePayload } from '../../src/features/setup/templates';
import { setupPayloadSchema } from '../../supabase/functions/_shared/setupSchema';

type U = Awaited<ReturnType<typeof newUser>>;

let owner: U, manager: U, emp1: U, emp2: U, outsider: U;
let locationId: string;

async function invite(role: 'manager' | 'employee', positionId: string | null = null) {
  const res = must(
    await owner.client.rpc('create_invitation', { p_location: locationId, p_role: role, p_position: positionId ?? undefined }),
  ) as { token: string };
  return res.token;
}

describe('Odklik main scenario', () => {
  beforeAll(async () => {
    [owner, manager, emp1, emp2, outsider] = await Promise.all([
      newUser('Majiteľ Test'),
      newUser('Vedúca Test'),
      newUser('Barista Jano'),
      newUser('Čašníčka Eva'),
      newUser('Cudzí Človek'),
    ]);
  });

  it('1-2. owner registers and creates a restaurant', async () => {
    const loc = must(await owner.client.rpc('create_location', { p_name: 'Kaviareň Test', p_kind: 'cafe' }));
    locationId = loc.id;
    expect(loc.name).toBe('Kaviareň Test');
    const mem = must(await owner.client.from('memberships').select('role').eq('location_id', locationId).single());
    expect(mem.role).toBe('owner');
  });

  it('3-4. setup proposal (template fallback) is stored as draft, edited and applied', async () => {
    const payload = setupPayloadSchema.parse(templatePayload('cafe'));
    const proposal = must(
      await owner.client
        .from('setup_proposals')
        .insert({ location_id: locationId, source: 'template', payload })
        .select('id')
        .single(),
    );
    // nothing applied yet
    const before = must(await owner.client.from('task_templates').select('id').eq('location_id', locationId));
    expect(before).toHaveLength(0);

    // owner edits: drop the last checklist item, keep no log forms
    const edited = { ...payload, log_forms: [] };
    edited.checklists[0].items = edited.checklists[0].items.slice(0, -1);
    const result = must(await owner.client.rpc('apply_setup_proposal', { p_proposal: proposal.id, p_payload: edited })) as Record<string, number>;
    expect(result.checklists).toBe(payload.checklists.length);

    // applying twice is refused
    const again = await owner.client.rpc('apply_setup_proposal', { p_proposal: proposal.id, p_payload: edited });
    expect(again.error?.message).toBe('proposal_already_applied');

    // employees cannot apply proposals
    const p2 = must(await owner.client.from('setup_proposals').insert({ location_id: locationId, source: 'template', payload }).select('id').single());
    const forbidden = await outsider.client.rpc('apply_setup_proposal', { p_proposal: p2.id, p_payload: edited });
    expect(forbidden.error?.message).toBe('forbidden');
  });

  it('5-6. owner invites three people; they join with their own accounts', async () => {
    const positions = must(await owner.client.from('positions').select('id, name').eq('location_id', locationId));
    const barista = positions.find((p) => p.name === 'Barista')!;
    const tManager = await invite('manager');
    const tEmp1 = await invite('employee', barista.id);
    const tEmp2 = await invite('employee');

    const preview = must(await emp1.client.rpc('get_invitation', { p_token: tEmp1 })) as { valid: boolean; location_name: string };
    expect(preview.valid).toBe(true);
    expect(preview.location_name).toBe('Kaviareň Test');

    expect(must(await manager.client.rpc('accept_invitation', { p_token: tManager }))).toBe(locationId);
    expect(must(await emp1.client.rpc('accept_invitation', { p_token: tEmp1 }))).toBe(locationId);
    expect(must(await emp2.client.rpc('accept_invitation', { p_token: tEmp2 }))).toBe(locationId);

    // token is single-use
    const reuse = await outsider.client.rpc('accept_invitation', { p_token: tEmp2 });
    expect(reuse.error?.message).toBe('invitation_invalid');

    // employee cannot invite managers
    const bad = await emp1.client.rpc('create_invitation', { p_location: locationId, p_role: 'manager' });
    expect(bad.error?.message).toBe('forbidden');
  });

  it('isolation: outsider sees nothing from the location', async () => {
    const other = must(await outsider.client.rpc('create_location', { p_name: 'Iná prevádzka' }));
    const tasks = must(await outsider.client.from('tasks').select('id').eq('location_id', locationId));
    expect(tasks).toHaveLength(0);
    const locs = must(await outsider.client.from('locations').select('id'));
    expect(locs.map((l) => l.id)).toEqual([other.id]);
    const ensure = await outsider.client.rpc('ensure_today', { p_location: locationId });
    expect(ensure.error?.message).toBe('forbidden');
    // direct writes to tasks are blocked by RLS
    const direct = await emp1.client.from('tasks').update({ status: 'done' }).eq('location_id', locationId).select();
    expect(direct.data ?? []).toHaveLength(0);
  });

  let importantTaskId: string;

  it('7. each employee sees today’s tasks (recurring instances generated once)', async () => {
    must(await emp1.client.rpc('ensure_today', { p_location: locationId }));
    const n = must(await emp2.client.rpc('ensure_today', { p_location: locationId }));
    expect(n).toBe(0); // idempotent
    const tasks = must(await emp1.client.from('tasks').select('id, title, template_id').eq('location_id', locationId));
    expect(tasks.length).toBeGreaterThan(5);

    // manager creates an important ad-hoc task for emp1 that needs approval
    const t = must(
      await manager.client.rpc('create_task', {
        p_location: locationId,
        p_title: 'Vyčistiť kávovar – hĺbkové čistenie',
        p_assign_user: emp1.id,
        p_priority: 'high',
        p_requires_approval: true,
        p_client_request_id: randomUUID(),
      }),
    );
    importantTaskId = t.id;
    const notif = must(await emp1.client.from('notifications').select('type').eq('entity_id', t.id));
    expect(notif.map((x) => x.type)).toContain('task_assigned');

    // emp2 is not an assignee -> cannot complete it
    const denied = await emp2.client.rpc('complete_task', { p_task: t.id });
    expect(denied.error?.message).toBe('forbidden');
  });

  it('8-10. employee completes, concurrent double-complete is safe, manager approves', async () => {
    const [a, b] = await Promise.all([
      emp1.client.rpc('complete_task', { p_task: importantTaskId, p_note: 'Hotovo' }),
      emp1.client.rpc('complete_task', { p_task: importantTaskId, p_note: 'Hotovo 2' }),
    ]);
    expect(a.error).toBeNull();
    expect(b.error).toBeNull();
    const events = must(await owner.client.from('task_events').select('type').eq('task_id', importantTaskId));
    expect(events.filter((e) => e.type === 'completed')).toHaveLength(1);

    // 9. owner sees the update
    const seen = must(await owner.client.from('tasks').select('status, completed_by').eq('id', importantTaskId).single());
    expect(seen.status).toBe('awaiting_approval');
    expect(seen.completed_by).toBe(emp1.id);

    // employee cannot approve
    const notAllowed = await emp2.client.rpc('review_task', { p_task: importantTaskId, p_approve: true });
    expect(notAllowed.error?.message).toBe('forbidden');

    const approved = must(await manager.client.rpc('review_task', { p_task: importantTaskId, p_approve: true }));
    expect(approved.status).toBe('done');
    expect(approved.approved_by).toBe(manager.id);
  });

  it('photo requirement is enforced server-side', async () => {
    const t = must(
      await manager.client.rpc('create_task', { p_location: locationId, p_title: 'Foto vitríny', p_requires_photo: true }),
    );
    const res = await emp2.client.rpc('complete_task', { p_task: t.id });
    expect(res.error?.message).toBe('photo_required');
  });

  let handoverId: string;

  it('11. employee starts a shift and hands it over', async () => {
    const shift = must(await emp1.client.rpc('start_shift', { p_location: locationId }));
    expect(shift.status).toBe('active');
    const reqId = randomUUID();
    const h = must(
      await emp1.client.rpc('create_handover', {
        p_location: locationId,
        p_shift: shift.id,
        p_message: 'Došlo ovsené mlieko, objednané na zajtra.',
        p_important: true,
        p_to_user: emp2.id,
        p_client_request_id: reqId,
      }),
    );
    handoverId = h.id;
    expect(Array.isArray(h.open_tasks)).toBe(true);
    // repeated submit returns the same handover
    const again = must(
      await emp1.client.rpc('create_handover', { p_location: locationId, p_shift: shift.id, p_message: 'x', p_client_request_id: reqId }),
    );
    expect(again.id).toBe(h.id);
    const closed = must(await owner.client.from('shifts').select('status').eq('id', shift.id).single());
    expect(closed.status).toBe('closed');
  });

  it('12. next employee accepts the handover', async () => {
    const own = await emp1.client.rpc('accept_handover', { p_handover: handoverId });
    expect(own.error?.message).toBe('cannot_accept_own_handover');
    const h = must(await emp2.client.rpc('accept_handover', { p_handover: handoverId }));
    expect(h.accepted_by).toBe(emp2.id);
    const active = must(await emp2.client.from('shifts').select('status, responsible_id').eq('location_id', locationId).eq('status', 'active'));
    expect(active.map((s) => s.responsible_id)).toContain(emp2.id);
  });

  it('13. owner reviews history', async () => {
    const handovers = must(await owner.client.from('handovers').select('id, from_user_id, accepted_by').eq('location_id', locationId));
    expect(handovers[0]).toMatchObject({ from_user_id: emp1.id, accepted_by: emp2.id });
    const audit = must(await owner.client.from('audit_log').select('action').eq('location_id', locationId));
    expect(audit.map((a) => a.action)).toEqual(expect.arrayContaining(['handover.created', 'handover.accepted', 'setup.applied']));
    const empAudit = must(await emp1.client.from('audit_log').select('id').eq('location_id', locationId));
    expect(empAudit).toHaveLength(0);
  });

  it('14. employee reports an issue; manager resolves it', async () => {
    const reqId = randomUUID();
    const issue = must(
      await emp2.client.rpc('create_issue', {
        p_location: locationId,
        p_title: 'Netesní chladnička č. 2',
        p_description: 'Teplota stúpa na 9 °C',
        p_category: 'equipment',
        p_priority: 'high',
        p_client_request_id: reqId,
      }),
    );
    const dup = must(
      await emp2.client.rpc('create_issue', {
        p_location: locationId, p_title: 'Netesní chladnička č. 2', p_description: '', p_category: 'equipment',
        p_priority: 'high', p_client_request_id: reqId,
      }),
    );
    expect(dup.id).toBe(issue.id);
    const n = must(await owner.client.from('notifications').select('type').eq('entity_id', issue.id));
    expect(n.map((x) => x.type)).toContain('issue_new');

    must(await manager.client.rpc('update_issue', { p_issue: issue.id, p_status: 'in_progress', p_assigned_to: manager.id, p_note: 'Volám servis' }));
    const resolved = must(await manager.client.rpc('update_issue', { p_issue: issue.id, p_status: 'resolved', p_assigned_to: manager.id }));
    expect(resolved.resolved_by).toBe(manager.id);
    const history = must(await emp2.client.from('issue_events').select('type').eq('issue_id', issue.id));
    expect(history.length).toBe(3);
  });

  it('15. data persists after sign-out / sign-in', async () => {
    await emp1.client.auth.signOut();
    const again = await signIn(emp1.email, emp1.password);
    const t = must(await again.from('tasks').select('status').eq('id', importantTaskId).single());
    expect(t.status).toBe('done');
  });

  it('hygiene log: entries validated, out-of-range flagged, immutable', async () => {
    const form = must(
      await owner.client
        .from('log_forms')
        .insert({
          location_id: locationId,
          name: 'Teplota chladničky',
          fields: [{ key: 'teplota', label: 'Teplota', type: 'number', unit: '°C', min: 0, max: 5, required: true }],
        })
        .select('id')
        .single(),
    );
    const missing = await emp2.client.rpc('add_log_entry', { p_form: form.id, p_values: {} });
    expect(missing.error?.message).toBe('field_required:teplota');
    const e = must(await emp2.client.rpc('add_log_entry', { p_form: form.id, p_values: { teplota: '7.5' }, p_comment: 'Po dodávke' }));
    expect(e.out_of_range).toBe(true);
    const upd = await emp2.client.from('log_entries').update({ comment: 'x' }).eq('id', e.id).select();
    expect(upd.data ?? []).toHaveLength(0);
    // managers cannot mark a form verified, owners can
    const mv = await manager.client.from('log_forms').update({ verified: true }).eq('id', form.id);
    expect(mv.error?.message).toBe('forbidden');
  });

  it('replacement: absence -> offer -> response -> confirmation', async () => {
    const start = new Date(Date.now() + 86400_000);
    const shift = must(
      await manager.client.rpc('create_shift', {
        p_location: locationId, p_name: 'Ranná', p_starts: start.toISOString(),
        p_ends: new Date(start.getTime() + 8 * 3600_000).toISOString(), p_responsible: emp1.id, p_members: [emp1.id],
      }),
    );
    must(await manager.client.rpc('report_absence', { p_shift: shift.id, p_user: emp1.id, p_reason: 'PN' }));
    const offer = must(await emp2.client.from('shift_offers').select('id, status').eq('shift_id', shift.id).single());
    must(await emp2.client.rpc('respond_to_offer', { p_offer: offer.id }));
    must(await manager.client.rpc('confirm_replacement', { p_offer: offer.id, p_user: emp2.id }));
    const members = must(await manager.client.from('shift_members').select('user_id').eq('shift_id', shift.id));
    expect(members.map((m) => m.user_id)).toEqual([emp2.id]);
  });

  it('training progress is per user', async () => {
    const steps = must(await emp2.client.from('training_steps').select('id').eq('location_id', locationId).limit(2));
    expect(steps.length).toBeGreaterThan(0);
    must(await emp2.client.from('training_progress').insert({ step_id: steps[0].id, user_id: emp2.id, location_id: locationId }));
    const spoof = await emp2.client.from('training_progress').insert({ step_id: steps[0].id, user_id: emp1.id, location_id: locationId });
    expect(spoof.error).not.toBeNull();
  });

  it('account deletion keeps history but removes the person', async () => {
    const del = await owner.client.rpc('delete_my_account');
    expect(del.error?.message).toBe('transfer_ownership_first');
    const ok = await emp2.client.rpc('delete_my_account');
    expect(ok.error).toBeNull();
    const handover = must(await owner.client.from('handovers').select('accepted_by, accepted_at').eq('id', handoverId).single());
    expect(handover.accepted_by).toBeNull();
    expect(handover.accepted_at).not.toBeNull();
  });
});

export type { Client };
