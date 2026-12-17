'use client'

import { Children, cloneElement, isValidElement, useId } from 'react'

import { cn } from '@/lib/utils/cn'
import { FormFieldContext, type FormFieldA11y } from './formFieldContext'
import { Input } from './Input'
import { Select } from './Select'

/**
 * Field label + help text, connected to the field it labels.
 *
 * The label uses the RN `caption` type variant — 11px bold, uppercase, 1.5px
 * tracking — which is what the app puts above every input. It reads much smaller
 * than the old 14px sentence-case label; that is the intended change.
 *
 * CONNECTED (accessibility A1, 2026-12-16). The label used to be drawn but not
 * tied to anything: a screen reader named the sign-in password field by its
 * placeholder ("••••••••"), clicking a label did nothing, and "click Email" by
 * voice found nothing. Now the label carries `htmlFor`, and the field gets the
 * matching `id`, plus `aria-describedby` for the helper or error line and
 * `aria-invalid` when there is an error:
 * - the kit's `Input` and `Select` read them from context, wherever they sit
 *   inside the field (a wrapping `<div>` is fine);
 * - a bare `<input>`, `<select>` or `<textarea>` as the direct child is given
 *   them by `cloneElement`.
 * A field holding anything else (a date picker, a block of text, a checkbox with
 * its own label) keeps a plain label: pointing it at a button would replace the
 * button's own text, so those name themselves. `formField.guard.test.ts` holds
 * this.
 */
type FormFieldProps = {
  label: string
  helperText?: string
  error?: string
  children: React.ReactNode
  className?: string
}

const NATIVE_FIELDS = new Set(['input', 'select', 'textarea'])

type ElementProps = { children?: React.ReactNode; type?: string; id?: string }

/**
 * How many labellable controls the children hold, and whether the only one is a
 * bare native element sitting directly inside (the case `cloneElement` covers).
 * Walks the JSX handed in, not the rendered output, so a custom component that
 * draws an input of its own (a picker) is not counted.
 */
function findControls(children: React.ReactNode, depth = 0): { count: number; directNative: boolean } {
  let count = 0
  let directNative = false
  for (const child of Children.toArray(children)) {
    if (!isValidElement(child)) continue
    const props = child.props as ElementProps
    if (child.type === Input || child.type === Select) {
      count += 1
    } else if (typeof child.type === 'string' && NATIVE_FIELDS.has(child.type)) {
      // A checkbox or radio inside a field carries its own <label>; it is not what the field names.
      if (child.type === 'input' && (props.type === 'checkbox' || props.type === 'radio')) continue
      count += 1
      if (depth === 0) directNative = true
    } else if (typeof child.type === 'string' && child.type !== 'label' && depth < 3) {
      const inner = findControls(props.children, depth + 1)
      count += inner.count
    }
  }
  return { count, directNative: directNative && count === 1 }
}

export function FormField({ label, helperText, error, children, className }: FormFieldProps) {
  const id = useId()
  const noteId = `${id}-note`
  const note = error || helperText
  const { count, directNative } = findControls(children)
  const connected = count === 1

  const a11y: FormFieldA11y = {
    id,
    describedBy: note ? noteId : undefined,
    invalid: Boolean(error),
  }

  let content = children
  if (connected && directNative) {
    content = Children.map(children, (child) => {
      if (!isValidElement(child) || typeof child.type !== 'string' || !NATIVE_FIELDS.has(child.type)) return child
      const props = child.props as ElementProps & { 'aria-describedby'?: string; 'aria-invalid'?: boolean }
      return cloneElement(child as React.ReactElement<Record<string, unknown>>, {
        id: props.id ?? id,
        'aria-describedby': props['aria-describedby'] ?? a11y.describedBy,
        'aria-invalid': props['aria-invalid'] ?? (a11y.invalid || undefined),
      })
    })
  }

  return (
    <div className={className}>
      <label htmlFor={connected ? id : undefined} className={cn('block t-caption text-muted mb-2')}>
        {label}
      </label>
      {connected ? <FormFieldContext.Provider value={a11y}>{content}</FormFieldContext.Provider> : children}
      {error ? (
        <p id={noteId} className="t-detail text-danger-600 mt-1.5">{error}</p>
      ) : helperText ? (
        <p id={noteId} className="t-detail text-muted mt-1.5">{helperText}</p>
      ) : null}
    </div>
  )
}
