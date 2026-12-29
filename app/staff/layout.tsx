import type { Metadata } from 'next'
import { StaffApp } from '@/components/staff/StaffApp'

export const metadata: Metadata = { title: 'Staff', robots: { index: false, follow: false } }

/** The whole portal is drawn here from the address, so it stays put while the page underneath changes. */
export default function StaffLayout() {
  return <StaffApp />
}
