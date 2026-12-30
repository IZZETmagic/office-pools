import { NextResponse, type NextRequest } from 'next/server'

/**
 * The only way into a scheduled job, and the calls jobs make to each other: `Bearer <CRON_SECRET>`.
 * Null when the caller has it, else the answer to give. No signed-in person gets in, whoever they are:
 * staff restart things from /staff.
 */
export function refuseWithoutJobKey(request: NextRequest): NextResponse | null {
  const secret = process.env.CRON_SECRET
  if (secret && request.headers.get('authorization') === `Bearer ${secret}`) return null
  return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
}
