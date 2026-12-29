import type { Instrumentation } from 'next'

// Every error nothing else caught, on a page or a call. Staff see them in System health.
export const onRequestError: Instrumentation.onRequestError = async (error, _request, context) => {
  if (process.env.NEXT_RUNTIME === 'edge') return
  const { reportServerError } = await import('./lib/errors/report')
  // The route's pattern, never the address: that has ids in it
  await reportServerError(context.routePath, error)
}
