import { invoiceLink } from '@/lib/staff/read/finance'
import { idFrom, staffRoute } from '@/lib/staff/route'

export const GET = staffRoute(({ admin, params }) => invoiceLink(admin, idFrom(params)), 'super_admin')
