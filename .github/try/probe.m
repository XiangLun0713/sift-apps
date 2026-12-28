// Temporary: finds out which kind of window shows over a full-screen app. Taken out before the pull request.
#import <Cocoa/Cocoa.h>
#import <objc/runtime.h>
#import <Carbon/Carbon.h>
@interface CGVirtualDisplayMode : NSObject
- (instancetype)initWithWidth:(NSUInteger)w height:(NSUInteger)h refreshRate:(double)r;
@end
@interface CGVirtualDisplaySettings : NSObject
@property(retain) NSArray *modes; @property unsigned int hiDPI;
@end
@interface CGVirtualDisplayDescriptor : NSObject
@property(retain) dispatch_queue_t queue; @property(retain) NSString *name;
@property unsigned int maxPixelsWide, maxPixelsHigh, productID, vendorID, serialNum;
@property CGSize sizeInMillimeters; @property(copy) void (^terminationHandler)(id, id);
@end
@interface CGVirtualDisplay : NSObject
- (instancetype)initWithDescriptor:(id)d; - (BOOL)applySettings:(id)s; @property(readonly) unsigned int displayID;
@end
@interface Quiet : NSWindow @end
@implementation Quiet - (BOOL)canBecomeKeyWindow { return NO; } - (BOOL)canBecomeMainWindow { return NO; } @end
@interface QuietPanel : NSPanel @end
@implementation QuietPanel - (BOOL)canBecomeKeyWindow { return NO; } - (BOOL)canBecomeMainWindow { return NO; } @end
static void later(double s, void (^b)(void)) { dispatch_after(dispatch_time(0, (int64_t)(s*1e9)), dispatch_get_main_queue(), b); }
int main(int argc, char **argv) { @autoreleasepool {
  NSString *what = @(argv[1]);
  if ([what isEqual:@"list"]) {
    printf("front: %s\n", NSWorkspace.sharedWorkspace.frontmostApplication.localizedName.UTF8String);
    for (NSScreen *s in NSScreen.screens) printf("screen %s scale %.0f visible %s\n", NSStringFromRect(s.frame).UTF8String, s.backingScaleFactor, NSStringFromRect(s.visibleFrame).UTF8String);
    NSArray *all = CFBridgingRelease(CGWindowListCopyWindowInfo(kCGWindowListOptionOnScreenOnly, 0));
    for (NSDictionary *w in all) { NSDictionary *b = w[@"kCGWindowBounds"];
      printf("  %s | layer %s | pid %s | %s,%s %sx%s\n", [w[@"kCGWindowOwnerName"] UTF8String], [w[@"kCGWindowLayer"] description].UTF8String, [w[@"kCGWindowOwnerPID"] description].UTF8String,
        [b[@"X"] description].UTF8String,[b[@"Y"] description].UTF8String,[b[@"Width"] description].UTF8String,[b[@"Height"] description].UTF8String); }
    return 0; }
  if ([what isEqual:@"click"] || [what isEqual:@"move"] || [what isEqual:@"rclick"]) { BOOL right = [what isEqual:@"rclick"]; CGPoint p = {atof(argv[2]), atof(argv[3])};
    CGEventType t[] = {kCGEventMouseMoved, kCGEventMouseMoved, right?kCGEventRightMouseDown:kCGEventLeftMouseDown, right?kCGEventRightMouseUp:kCGEventLeftMouseUp};
    for (int i=0;i<([what isEqual:@"move"]?2:4);i++) { CGPoint q = p; if (i==0) q.x -= 40; CGEventRef e = CGEventCreateMouseEvent(0,t[i],q,right); CGEventSetFlags(e,0); CGEventPost(kCGHIDEventTap,e); usleep(400000);} return 0; }
  if ([what isEqual:@"key"]) { for (int d=1; d>=0; d--) { CGEventPost(kCGHIDEventTap, CGEventCreateKeyboardEvent(0, 7, d)); usleep(100000);} return 0; }
  if ([what isEqual:@"press"]) { // press <code> [cmd|opt|ctrl|shift]
    CGEventFlags f = 0; for (int i=3;i<argc;i++) { NSString *m=@(argv[i]); f |= [m isEqual:@"cmd"]?kCGEventFlagMaskCommand:[m isEqual:@"opt"]?kCGEventFlagMaskAlternate:[m isEqual:@"ctrl"]?kCGEventFlagMaskControl:kCGEventFlagMaskShift; }
    for (int d=1; d>=0; d--) { CGEventRef e = CGEventCreateKeyboardEvent(0, atoi(argv[2]), d); CGEventSetFlags(e, f); CGEventPost(kCGHIDEventTap, e); usleep(60000);} return 0; }
  if ([what isEqual:@"drag"]) { // drag x1 y1 x2 y2 ms
    CGPoint a={atof(argv[2]),atof(argv[3])}, b={atof(argv[4]),atof(argv[5])}; int n=atoi(argv[6])/8;
    CGEventPost(kCGHIDEventTap, CGEventCreateMouseEvent(0,kCGEventMouseMoved,a,0)); usleep(300000);
    CGEventPost(kCGHIDEventTap, CGEventCreateMouseEvent(0,kCGEventLeftMouseDown,a,0)); usleep(200000);
    for (int i=0;i<=n;i++) { double t=(double)i/n; CGPoint q={a.x+(b.x-a.x)*t, a.y+(b.y-a.y)*t}; CGEventPost(kCGHIDEventTap, CGEventCreateMouseEvent(0,kCGEventLeftMouseDragged,q,0)); usleep(8000);} 
    usleep(200000); CGEventPost(kCGHIDEventTap, CGEventCreateMouseEvent(0,kCGEventLeftMouseUp,b,0)); return 0; }
  if ([what isEqual:@"watch"]) { // every click, and the window below it
    [NSEvent addGlobalMonitorForEventsMatchingMask:NSEventMaskLeftMouseDown|NSEventMaskLeftMouseUp handler:^(NSEvent *e){ NSPoint p = NSEvent.mouseLocation;
      printf("%s at %.0f,%.0f window %ld front %s\n", e.type==NSEventTypeLeftMouseDown?"down":"up", p.x, p.y, (long)[NSWindow windowNumberAtPoint:p belowWindowWithWindowNumber:0], NSWorkspace.sharedWorkspace.frontmostApplication.localizedName.UTF8String); fflush(stdout); }];
    [NSApplication.sharedApplication run]; }
  if ([what isEqual:@"ime"]) { // ime <id>
    NSString *want=@(argv[2]); NSArray *l=CFBridgingRelease(TISCreateInputSourceList(NULL, true));
    for (int pass=0; pass<2; pass++) for (id o in l) { TISInputSourceRef s=(__bridge TISInputSourceRef)o; NSString *n=(__bridge NSString*)TISGetInputSourceProperty(s,kTISPropertyInputSourceID);
      if (pass==0 && [want hasPrefix:n]) printf("enable %s %d\n", n.UTF8String, (int)TISEnableInputSource(s));
      if (pass==1 && [n isEqual:want]) printf("select %s %d\n", n.UTF8String, (int)TISSelectInputSource(s)); }
    CFRunLoopRunInMode(kCFRunLoopDefaultMode,1,false); TISInputSourceRef c=TISCopyCurrentKeyboardInputSource(); printf("now %s\n", [(__bridge NSString*)TISGetInputSourceProperty(c,kTISPropertyInputSourceID) UTF8String]); return 0; }
  if ([what isEqual:@"display"]) {
    CGVirtualDisplayDescriptor *d = [NSClassFromString(@"CGVirtualDisplayDescriptor") new];
    d.queue = dispatch_get_main_queue(); d.name = @"Second"; d.maxPixelsWide = 2560; d.maxPixelsHigh = 1600; d.sizeInMillimeters = CGSizeMake(300,190);
    d.productID = 0x1234; d.vendorID = 0x3456; d.serialNum = argc>2?atoi(argv[2]):1;
    CGVirtualDisplay *v = [[NSClassFromString(@"CGVirtualDisplay") alloc] initWithDescriptor:d];
    CGVirtualDisplaySettings *s = [NSClassFromString(@"CGVirtualDisplaySettings") new]; s.hiDPI = 1;
    s.modes = @[[[NSClassFromString(@"CGVirtualDisplayMode") alloc] initWithWidth:1280 height:800 refreshRate:60]];
    printf("display %u %d\n", v.displayID, [v applySettings:s]); fflush(stdout);
    CFRunLoopRun(); (void)[v description]; }
  NSApplication *app = NSApplication.sharedApplication; app.activationPolicy = NSApplicationActivationPolicyRegular;
  NSRect f = NSScreen.mainScreen.visibleFrame; static NSWindow *w;
  if ([what isEqual:@"full"]) {
    w = [[NSWindow alloc] initWithContentRect:NSMakeRect(100,100,700,500) styleMask:15 backing:2 defer:NO];
    w.title = @"Other app"; w.backgroundColor = NSColor.systemTealColor; w.collectionBehavior = NSWindowCollectionBehaviorFullScreenPrimary;
    [NSEvent addLocalMonitorForEventsMatchingMask:NSEventMaskLeftMouseDown|NSEventMaskKeyDown handler:^(NSEvent *e){ fprintf(stderr,"other app got %s\n", e.type==NSEventTypeKeyDown?"a key":"a click"); return (NSEvent*)(e.type==NSEventTypeKeyDown?nil:e); }];
    later(.5, ^{ [app activateIgnoringOtherApps:YES]; [w makeKeyAndOrderFront:nil]; });
    if (argc<3) later(2, ^{ [w toggleFullScreen:nil]; });
    [app run]; }
  // window, joins, mask, panel, swapped
  BOOL swap = [what isEqual:@"swapped"]; BOOL panel = [what isEqual:@"panel"];
  w = [[(panel ? QuietPanel.class : Quiet.class) alloc] initWithContentRect:f styleMask:(panel?NSWindowStyleMaskNonactivatingPanel:0) backing:2 defer:NO];
  NSUInteger all = NSWindowCollectionBehaviorCanJoinAllSpaces|NSWindowCollectionBehaviorFullScreenAuxiliary|NSWindowCollectionBehaviorStationary|NSWindowCollectionBehaviorIgnoresCycle;
  if ([what isEqual:@"joins"]) all |= NSWindowCollectionBehaviorCanJoinAllApplications;
  if (swap) object_setClass(w, QuietPanel.class);
  if (swap || [what isEqual:@"mask"]) w.styleMask |= NSWindowStyleMaskNonactivatingPanel;
  fprintf(stderr, "sizes: window %zu panel %zu\n", class_getInstanceSize(NSWindow.class), class_getInstanceSize(NSPanel.class));
  w.collectionBehavior = all; w.level = NSFloatingWindowLevel; if (panel||swap) ((NSPanel*)w).hidesOnDeactivate = NO;
  w.opaque = NO; w.backgroundColor = NSColor.clearColor; w.ignoresMouseEvents = YES; w.hasShadow = NO;
  NSView *v = [[NSView alloc] initWithFrame:NSMakeRect(300,0,200,150)]; v.wantsLayer = YES; v.layer.backgroundColor = NSColor.redColor.CGColor; [w.contentView addSubview:v];
  later(.5, ^{ [w orderFrontRegardless]; });
  [app run];
} return 0; }
