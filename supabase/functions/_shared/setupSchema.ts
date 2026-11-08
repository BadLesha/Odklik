// Shared between the browser (Vite) and the `ai-setup` Edge Function (Deno).
// Keep this file free of runtime-specific imports.
import { z } from 'zod';

const hhmm = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Čas v tvare HH:MM')
  .nullable()
  .optional()
  .transform((v) => v ?? null);

const name = (max: number) => z.string().trim().min(1).max(max);
const priority = z.enum(['low', 'normal', 'high']).default('normal');

export const setupItemSchema = z.object({
  title: name(200),
  description: z.string().max(2000).default(''),
  position: z.string().max(60).nullable().optional().transform((v) => v || null),
  due_time: hhmm,
  priority,
  requires_photo: z.boolean().default(false),
  requires_approval: z.boolean().default(false),
});

export const setupChecklistSchema = z.object({
  name: name(100),
  day_part: z.enum(['opening', 'during', 'closing', 'anytime']),
  items: z.array(setupItemSchema).max(40),
});

export const setupRecurringSchema = setupItemSchema.extend({
  recurrence: z.enum(['daily', 'weekly']),
  weekdays: z.array(z.number().int().min(1).max(7)).min(1).max(7),
});

export const setupTrainingSchema = z.object({
  title: name(150),
  description: z.string().max(2000).default(''),
  position: z.string().max(60).nullable().optional().transform((v) => v || null),
  steps: z
    .array(z.object({ title: name(150), body: z.string().max(5000).default('') }))
    .min(1)
    .max(20),
});

export const logFieldSchema = z.object({
  key: z.string().regex(/^[a-z][a-z0-9_]{0,30}$/),
  label: name(80),
  type: z.enum(['number', 'text', 'boolean']),
  unit: z.string().max(10).nullable().optional().transform((v) => v || null),
  min: z.number().nullable().optional().transform((v) => v ?? null),
  max: z.number().nullable().optional().transform((v) => v ?? null),
  required: z.boolean().default(false),
});
export type LogField = z.infer<typeof logFieldSchema>;

export const logFormSchema = z.object({
  name: name(120),
  description: z.string().max(1000).default(''),
  fields: z.array(logFieldSchema).min(1).max(20),
});

export const setupPayloadSchema = z.object({
  positions: z.array(z.object({ name: name(60), description: z.string().max(500).default('') })).max(15),
  checklists: z.array(setupChecklistSchema).max(10),
  recurring_tasks: z.array(setupRecurringSchema).max(40),
  trainings: z.array(setupTrainingSchema).max(15),
  /** Suggestions only. The UI keeps them unchecked; the owner decides. */
  log_forms: z.array(logFormSchema).max(10).default([]),
});

export type SetupPayload = z.infer<typeof setupPayloadSchema>;
export type SetupItem = z.infer<typeof setupItemSchema>;
export type SetupRecurring = z.infer<typeof setupRecurringSchema>;

/** Positions referenced by items must exist in `positions`; unknown ones are dropped to null. */
export function normalizePayload(p: SetupPayload): SetupPayload {
  const known = new Set(p.positions.map((x) => x.name));
  const fix = <T extends { position: string | null }>(x: T): T => ({
    ...x,
    position: x.position && known.has(x.position) ? x.position : null,
  });
  return {
    ...p,
    checklists: p.checklists.map((c) => ({ ...c, items: c.items.map(fix) })),
    recurring_tasks: p.recurring_tasks.map(fix),
    trainings: p.trainings.map(fix),
  };
}

const itemJson = {
  type: 'object',
  additionalProperties: false,
  required: ['title', 'description', 'position', 'due_time', 'priority', 'requires_photo', 'requires_approval'],
  properties: {
    title: { type: 'string' },
    description: { type: 'string' },
    position: { type: ['string', 'null'] },
    due_time: { type: ['string', 'null'], description: 'HH:MM' },
    priority: { type: 'string', enum: ['low', 'normal', 'high'] },
    requires_photo: { type: 'boolean' },
    requires_approval: { type: 'boolean' },
  },
} as const;

/** JSON Schema given to the model (kept by hand in sync with the Zod schema above). */
export const setupJsonSchemaForModel = {
  type: 'object',
  additionalProperties: false,
  required: ['positions', 'checklists', 'recurring_tasks', 'trainings', 'log_forms'],
  properties: {
    positions: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['name', 'description'],
        properties: { name: { type: 'string' }, description: { type: 'string' } },
      },
    },
    checklists: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['name', 'day_part', 'items'],
        properties: {
          name: { type: 'string' },
          day_part: { type: 'string', enum: ['opening', 'during', 'closing', 'anytime'] },
          items: { type: 'array', items: itemJson },
        },
      },
    },
    recurring_tasks: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: [
          'title', 'description', 'position', 'due_time', 'priority', 'requires_photo',
          'requires_approval', 'recurrence', 'weekdays',
        ],
        properties: {
          title: { type: 'string' },
          description: { type: 'string' },
          position: { type: ['string', 'null'] },
          due_time: { type: ['string', 'null'], description: 'HH:MM' },
          priority: { type: 'string', enum: ['low', 'normal', 'high'] },
          requires_photo: { type: 'boolean' },
          requires_approval: { type: 'boolean' },
          recurrence: { type: 'string', enum: ['daily', 'weekly'] },
          weekdays: { type: 'array', items: { type: 'integer' }, description: 'ISO 1=Mon..7=Sun' },
        },
      },
    },
    trainings: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['title', 'description', 'position', 'steps'],
        properties: {
          title: { type: 'string' },
          description: { type: 'string' },
          position: { type: ['string', 'null'] },
          steps: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['title', 'body'],
              properties: { title: { type: 'string' }, body: { type: 'string' } },
            },
          },
        },
      },
    },
    log_forms: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['name', 'description', 'fields'],
        properties: {
          name: { type: 'string' },
          description: { type: 'string' },
          fields: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['key', 'label', 'type', 'unit', 'min', 'max', 'required'],
              properties: {
                key: { type: 'string', description: 'snake_case, a-z0-9_' },
                label: { type: 'string' },
                type: { type: 'string', enum: ['number', 'text', 'boolean'] },
                unit: { type: ['string', 'null'] },
                min: { type: ['number', 'null'] },
                max: { type: ['number', 'null'] },
                required: { type: 'boolean' },
              },
            },
          },
        },
      },
    },
  },
} as const;
