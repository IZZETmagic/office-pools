import type { NextRequest } from 'next/server'
import { staffJson } from '@/lib/staff/route'
import { realDeps, takeStep } from '@/lib/staff/signIn'

export async function POST(request: NextRequest) {
  try {
    return staffJson(await takeStep(await realDeps(), await request.json().catch(() => null)))
  } catch (e) {
    console.error('[staff] sign-in', e)
    return staffJson({ error: 'failed' }, 500)
  }
}
