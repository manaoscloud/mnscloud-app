/** What a window resize does to the main drawer. */
export type DrawerResizeAction = 'close' | 'restore' | 'keep';

/**
 * Only a change of layout acts on the drawer: entering the handset layout (or the first layout
 * on a handset) closes it, leaving it restores the desktop drawer. A resize that keeps the
 * handset layout, such as the Android soft keyboard opening for the menu search or the browser
 * bar hiding, leaves an open drawer open.
 */
export function drawerResizeAction(
  firstLayout: boolean,
  wasHandset: boolean,
  isHandset: boolean,
): DrawerResizeAction {
  if (isHandset) return firstLayout || !wasHandset ? 'close' : 'keep';
  return wasHandset ? 'restore' : 'keep';
}
