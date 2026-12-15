/** Where a user lands after login (and where "Dashboard" points), based on their role. */
export function homeRouteForRole(role?: string | null): string {
  switch ((role || '').trim().toLowerCase()) {
    case 'executive':
      return '/executive-dashboard'
    case 'hr':
      return '/hr'
    default:
      return '/dashboard'
  }
}
