import { readSearch } from '@/lib/staff/read/search'
import { staffRoute } from '@/lib/staff/route'

// ⚠ POST, so an email somebody searches for never sits in a web address or a request log
export const POST = staffRoute(async ({ admin, request }) => readSearch(admin, (await request.json().catch(() => null))?.q))
