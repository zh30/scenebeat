/**
 * Input_Validator of the WebMCP Agent_Tools (scenebeat-webmcp, Requirement 4).
 *
 * Pure: no React, DOM, or browser API. Checks the raw input of one tool call
 * against the tool's FieldSpecs in the Tool_Catalog and returns a fresh, typed
 * input object, or the first offending field. Never throws.
 */
import { LIMITS, toolDefinition } from './webmcpTools';
import type { FieldSpec, ToolInputs, ToolName } from './webmcpTools';

export type InputCheck<N extends ToolName> =
  | { ok: true; input: ToolInputs[N] }
  | { ok: false; field: string };

/** The `field` reported when the input as a whole is not a plain object. */
const ROOT_FIELD = '$';

const hasOwn = (obj: object, key: string): boolean => Object.prototype.hasOwnProperty.call(obj, key);

/** Reduces a key to `[A-Za-z0-9_]` and cuts it to 30 characters, so it is safe to print. */
function safeFieldName(key: string): string {
  return key.replace(/[^A-Za-z0-9_]/g, '').slice(0, LIMITS.nameLength);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Rule 1: a JSON string is parsed, `undefined` is `{}`, anything else must be a plain object. */
function toObject(raw: unknown): Record<string, unknown> | null {
  if (raw === undefined) return {};
  if (typeof raw === 'string') {
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return null;
    }
    return isPlainObject(parsed) ? parsed : null;
  }
  return isPlainObject(raw) ? raw : null;
}

function fieldAccepts(field: FieldSpec, value: unknown): boolean {
  switch (field.kind) {
    case 'integer':
      return (
        typeof value === 'number' &&
        Number.isSafeInteger(value) &&
        value >= field.min &&
        (field.max === undefined || value <= field.max)
      );
    case 'string':
      return typeof value === 'string' && value.length <= field.maxLength;
    case 'enum':
      return typeof value === 'string' && field.values.includes(value);
  }
}

function check<N extends ToolName>(name: N, raw: unknown): InputCheck<N> {
  const source = toObject(raw);
  if (source === null) return { ok: false, field: ROOT_FIELD };

  const fields = toolDefinition(name).fields;
  for (const key of Object.keys(source)) {
    if (!fields.some((f) => f.name === key)) return { ok: false, field: safeFieldName(key) };
  }

  const input: Record<string, unknown> = {};
  for (const field of fields) {
    if (!hasOwn(source, field.name)) {
      if (field.required) return { ok: false, field: field.name };
      if (field.kind !== 'string' && field.default !== undefined) input[field.name] = field.default;
      continue;
    }
    const value = source[field.name];
    if (!fieldAccepts(field, value)) return { ok: false, field: field.name };
    input[field.name] = value;
  }
  return { ok: true, input: input as ToolInputs[N] };
}

/** Never throws. A JSON string is parsed first; undefined counts as {}. */
export function validateInput<N extends ToolName>(name: N, raw: unknown): InputCheck<N> {
  try {
    return check(name, raw);
  } catch {
    // A hostile object (a throwing getter or Proxy trap) is invalid as a whole.
    return { ok: false, field: ROOT_FIELD };
  }
}
