export const CHANGED = 'et:changed';
/** Broadcast that transactions/wallets/goals changed: screens refetch and achievements are re-checked. */
export const notifyChanged = () => window.dispatchEvent(new Event(CHANGED));
