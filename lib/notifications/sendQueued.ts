import 'server-only'
import { after } from 'next/server'
import { createAdminClient } from '@/lib/supabase/server'
import { COMPOSERS } from './composers'
import { dispatch } from './outbox'

/** Send what an action queued, after the answer has gone. The outbox retries anything that fails. */
export function sendQueued(ids: number[]): void {
  if (ids.length === 0) return
  after(() => dispatch(createAdminClient(), COMPOSERS, { ids }).then(
    () => undefined,
    (e) => console.error('[notices] not sent yet; the outbox will retry:', e),
  ))
}
