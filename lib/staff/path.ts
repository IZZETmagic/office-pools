/** Is this the staff portal? The player site's footer, presence, tag and sign-in refresh all stay off it. */
export const isStaffPath = (pathname: string | null | undefined): boolean => pathname === '/staff' || !!pathname?.startsWith('/staff/')
