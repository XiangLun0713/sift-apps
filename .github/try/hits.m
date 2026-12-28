// Temporary: which view of Sift's window gets a click, and who has the keyboard before and after.
#import <Cocoa/Cocoa.h>
static FILE *out;
static void tree(NSView *v, int deep) { if (deep > 3) return;
  fprintf(out, "  %*s%s %p %s hidden %d\n", deep*2, "", v.className.UTF8String, v, NSStringFromRect(v.frame).UTF8String, v.isHidden);
  for (NSView *s in v.subviews) tree(s, deep+1); }
__attribute__((constructor)) static void begin(void) {
  out = fopen("/tmp/hits", "a"); setvbuf(out, 0, _IOLBF, 0);
  dispatch_after(dispatch_time(0, 2*NSEC_PER_SEC), dispatch_get_main_queue(), ^{
    [NSEvent addLocalMonitorForEventsMatchingMask:NSEventMaskLeftMouseDown|NSEventMaskLeftMouseUp handler:^(NSEvent *e) {
      NSWindow *w = e.window; NSView *top = w.contentView.superview; NSView *hit = [top hitTest:[top convertPoint:e.locationInWindow fromView:nil]];
      fprintf(out, "%s %s in '%s' key %d active %d count %ld hit %s %p first %s %p\n", e.type==NSEventTypeLeftMouseDown?"down":"up", NSStringFromPoint(e.locationInWindow).UTF8String, w.title.UTF8String, w.isKeyWindow, NSApp.isActive, (long)e.clickCount, hit.className.UTF8String, hit, w.firstResponder.className.UTF8String, w.firstResponder);
      if (e.type==NSEventTypeLeftMouseDown) tree(w.contentView, 0);
      dispatch_after(dispatch_time(0, NSEC_PER_SEC/5), dispatch_get_main_queue(), ^{ fprintf(out, "  later first %s %p\n", w.firstResponder.className.UTF8String, w.firstResponder); });
      return e; }];
  });
}
