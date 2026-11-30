import { Directive, ElementRef, EventEmitter, HostListener, OnDestroy, Output } from '@angular/core';

/*
 * Adds a "press and hold" gesture to any element: <ion-item (appLongPress)="...">
 * Ionic doesn't have a built-in long-press event, so this listens to pointer events:
 * holding still for 550 ms fires the event. Moving the finger (for example to scroll the list
 * or to swipe the item sideways) cancels it. The tap that ends a long press is swallowed so it
 * doesn't also open the item.
 */
@Directive({
  selector: '[appLongPress]',
})
export class LongPressDirective implements OnDestroy {
  @Output() appLongPress = new EventEmitter<void>();

  private timer: ReturnType<typeof setTimeout> | null = null;
  private startX = 0;
  private startY = 0;
  private fired = false;
  private readonly holdMs = 550;
  private readonly moveTolerance = 10; // pixels the finger may drift before it counts as a scroll/swipe

  constructor(private element: ElementRef<HTMLElement>) {
    // The click right after a long press is cancelled in the capture phase, before Angular's (click).
    this.element.nativeElement.addEventListener('click', (event) => {
      if (this.fired) {
        event.stopPropagation();
        event.preventDefault();
        this.fired = false;
      }
    }, true);
  }

  @HostListener('pointerdown', ['$event'])
  onPointerDown(event: PointerEvent): void {
    this.fired = false;
    this.startX = event.clientX;
    this.startY = event.clientY;
    this.clear();
    this.timer = setTimeout(() => {
      this.fired = true;
      this.appLongPress.emit();
    }, this.holdMs);
  }

  @HostListener('pointermove', ['$event'])
  onPointerMove(event: PointerEvent): void {
    if (Math.abs(event.clientX - this.startX) > this.moveTolerance ||
        Math.abs(event.clientY - this.startY) > this.moveTolerance) {
      this.clear();
    }
  }

  @HostListener('pointerup')
  @HostListener('pointercancel')
  @HostListener('pointerleave')
  onPointerEnd(): void {
    this.clear();
  }

  /** Stops the phone's own long-press menu (copy/select) from appearing on top of ours. */
  @HostListener('contextmenu', ['$event'])
  onContextMenu(event: Event): void {
    event.preventDefault();
  }

  private clear(): void {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  ngOnDestroy(): void {
    this.clear();
  }
}
