import { cursorFrom } from '@/lib/staff/history'
import { readSent } from '@/lib/staff/read/broadcast'
import { staffRoute } from '@/lib/staff/route'

export const GET = staffRoute(({ admin, request }) => readSent(admin, cursorFrom(request.nextUrl.searchParams.get('before'))), 'super_admin')
