/** Home-screen greeting for the local hour (0–23). */
export function greeting(hour: number): string {
  if (hour >= 5 && hour < 12) return 'Morning, ready to ride?';
  if (hour >= 12 && hour < 18) return 'Afternoon, ready to ride?';
  if (hour >= 18 && hour < 22) return 'Evening, ready to ride?';
  return 'Riding late? Lights on.';
}

/** "this morning", "this afternoon", "this evening" or "tonight", for the local hour (0–23). */
export function partOfDay(hour: number): string {
  if (hour >= 5 && hour < 12) return 'this morning';
  if (hour >= 12 && hour < 18) return 'this afternoon';
  if (hour >= 18 && hour < 22) return 'this evening';
  return 'tonight';
}
