import { uploadLogo } from '@/lib/pools/saveDesign'
import { designRow } from '@/lib/staff/actions/pools'
import { idFrom, staffJson, staffRoute } from '@/lib/staff/route'

// Puts the picture where the editor can show it. The pool doesn't change until the design is saved.
export const POST = staffRoute(async ({ admin, params, request }) => {
  const poolId = idFrom(params)
  await designRow(admin, poolId)
  const file = await request.formData().then((f) => f.get('file'), () => null)
  const done = await uploadLogo(admin, poolId, file)
  return 'error' in done ? staffJson({ error: done.error }, done.status) : done
}, 'super_admin')
