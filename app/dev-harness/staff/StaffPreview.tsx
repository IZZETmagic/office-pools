'use client'

import { StaffApp } from '@/components/staff/StaffApp'
import { madeUpApi } from './madeUp'

export const StaffPreview = () => <StaffApp api={madeUpApi} base="/dev-harness/staff" />
