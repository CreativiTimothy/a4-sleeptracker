import { Injectable, Type } from '@angular/core';
import { ModalController, ModalOptions } from '@ionic/angular/standalone';

/**
 * Passed into editor modals so they can decide whether they are allowed to close.
 * The modal component fills in check() (for example, to ask "Discard changes?").
 */
export class LeaveGuard {
  check: (role?: string) => Promise<boolean> | boolean = () => true;
}

/*
 * One place to open modal pages (from the Ionic Components lecture: ModalController.create,
 * componentProps, and onDidDismiss). Every modal gets a LeaveGuard wired to Ionic's canDismiss,
 * which also covers swipe-to-close on iOS and the hardware back button on Android.
 */
@Injectable({
  providedIn: 'root'
})
export class ModalService {
  constructor(private modalController: ModalController) {}

  /** Opens a modal and waits for it to close. Returns what it was dismissed with and the role. */
  async open<T>(component: Type<unknown>, props: Record<string, unknown> = {},
                options: Partial<ModalOptions> = {}): Promise<{ data: T | null; role?: string }> {
    const guard = new LeaveGuard();
    const modal = await this.modalController.create({
      component,
      componentProps: { ...props, guard },
      canDismiss: async (_data?: unknown, role?: string) => guard.check(role),
      ...options,
    });
    await modal.present();
    const result = await modal.onDidDismiss<T>();
    return { data: result.data ?? null, role: result.role };
  }

  /** A bottom sheet that covers part of the screen (used for small pickers). */
  async openSheet<T>(component: Type<unknown>, props: Record<string, unknown> = {},
                     height = 0.6): Promise<{ data: T | null; role?: string }> {
    return this.open<T>(component, props, { breakpoints: [0, height, 1], initialBreakpoint: height });
  }
}
