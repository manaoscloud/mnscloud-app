import { drawerResizeAction } from './drawer-resize';

describe('drawerResizeAction', () => {
  it('closes the drawer on the first handset layout', () => {
    expect(drawerResizeAction(true, true, true)).toBe('close');
  });

  it('closes the drawer when the window shrinks into the handset layout', () => {
    expect(drawerResizeAction(false, false, true)).toBe('close');
  });

  it('keeps an open drawer when a handset resize keeps the layout (soft keyboard)', () => {
    expect(drawerResizeAction(false, true, true)).toBe('keep');
  });

  it('restores the desktop drawer when leaving the handset layout', () => {
    expect(drawerResizeAction(false, true, false)).toBe('restore');
  });

  it('does nothing on a desktop resize', () => {
    expect(drawerResizeAction(true, false, false)).toBe('keep');
    expect(drawerResizeAction(false, false, false)).toBe('keep');
  });
});
