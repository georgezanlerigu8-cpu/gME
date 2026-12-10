/** Home-screen greeting for the local hour (0–23). */
export function greeting(hour: number): string {
  if (hour >= 5 && hour < 12) return 'Morning, ready to ride?';
  if (hour >= 12 && hour < 18) return 'Afternoon, ready to ride?';
  if (hour >= 18 && hour < 22) return 'Evening, ready to ride?';
  return 'Riding late? Lights on.';
}
