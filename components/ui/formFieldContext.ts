'use client'

import { createContext, useContext } from 'react'

/**
 * What a `FormField` tells the one control it labels: the id its `<label htmlFor>` points at, the
 * id of its helper or error line, and whether it is in error. A file of its own so `Input` and
 * `Select` can read it without importing `FormField` (which imports them).
 */
export type FormFieldA11y = {
  id: string
  describedBy: string | undefined
  invalid: boolean
}

export const FormFieldContext = createContext<FormFieldA11y | null>(null)

/** The surrounding field's wiring, or null outside a `FormField`. */
export function useFormField(): FormFieldA11y | null {
  return useContext(FormFieldContext)
}
