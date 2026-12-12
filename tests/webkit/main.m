#import <Cocoa/Cocoa.h>
#import <WebKit/WebKit.h>
static WKWebView *view;
static WKWebExtensionController *controller;
static NSWindow *win;
@interface FreeCodeTestTab : NSObject <WKWebExtensionTab>
@end
@implementation FreeCodeTestTab
- (WKWebView *)webViewForWebExtensionContext:(WKWebExtensionContext *)ctx {return view;}
@end
static FreeCodeTestTab *qaTab;
static WKWebExtensionContext *testContext;
static int tries;
static BOOL navigatedToProblem;
static NSString *testScript;
static void inspect(void);

static void clickSelector(NSString *selector, NSInteger count) {
  NSData *selectorData=[NSJSONSerialization dataWithJSONObject:selector options:NSJSONWritingFragmentsAllowed error:nil];
  NSString *escaped=[[NSString alloc] initWithData:selectorData encoding:NSUTF8StringEncoding];
  NSString *script=[NSString stringWithFormat:@"(()=>{const host=document.querySelector('#freecode-panel');const root=host&&host.shadowRoot;const node=root&&root.querySelector(%@);if(!node)return null;const rect=node.getBoundingClientRect();return {x:rect.left+rect.width/2,y:rect.top+rect.height/2};})()",escaped];
  [view evaluateJavaScript:script completionHandler:^(id point,NSError *error) {
    if(error || ![point isKindOfClass:[NSDictionary class]]) {NSLog(@"Could not locate test control: %@",error.localizedDescription ?: selector);exit(2);}
    const CGFloat x=[point[@"x"] doubleValue], y=view.bounds.size.height-[point[@"y"] doubleValue];
    NSEvent *down=[NSEvent mouseEventWithType:NSEventTypeLeftMouseDown location:NSMakePoint(x,y)
      modifierFlags:0 timestamp:[NSProcessInfo processInfo].systemUptime windowNumber:win.windowNumber context:nil
      eventNumber:0 clickCount:1 pressure:1];
    NSEvent *up=[NSEvent mouseEventWithType:NSEventTypeLeftMouseUp location:NSMakePoint(x,y)
      modifierFlags:0 timestamp:[NSProcessInfo processInfo].systemUptime windowNumber:win.windowNumber context:nil
      eventNumber:0 clickCount:1 pressure:0];
    [view mouseDown:down];[view mouseUp:up];
    if(count>1) dispatch_after(dispatch_time(DISPATCH_TIME_NOW,NSEC_PER_MSEC*10),dispatch_get_main_queue(),^{clickSelector(selector,count-1);});
    else dispatch_after(dispatch_time(DISPATCH_TIME_NOW,NSEC_PER_SEC/20),dispatch_get_main_queue(),^{inspect();});
  }];
}
static void inspect(void) {
  [view evaluateJavaScript:testScript completionHandler:^(id data,NSError *e) {
    NSDictionary *action=[data[@"action"] isKindOfClass:[NSDictionary class]] ? data[@"action"] : nil;
    if(action[@"selector"]) {clickSelector(action[@"selector"],MAX((NSInteger)1,[action[@"count"] integerValue]));return;}
    if([data[@"reload"] boolValue]) {
      [view reload];
      dispatch_after(dispatch_time(DISPATCH_TIME_NOW,NSEC_PER_SEC),dispatch_get_main_queue(),^{inspect();});return;
    }
    if([data[@"nextProblem"] boolValue] && !navigatedToProblem) {
      navigatedToProblem=YES;
      // An extension options view is restricted to its own origin. Use a normal
      // browsing view with the same loaded controller for the LeetCode tab.
      WKWebViewConfiguration *config=[WKWebViewConfiguration new];
      config.websiteDataStore=[WKWebsiteDataStore nonPersistentDataStore];
      config.webExtensionController=controller;
      if (@available(macOS 14.0,*)) config.preferences.inactiveSchedulingPolicy=WKInactiveSchedulingPolicyNone;
      view=[[WKWebView alloc] initWithFrame:NSMakeRect(0,0,1100,750) configuration:config];
      win.contentView=view;[win makeFirstResponder:view];
      NSString *target=[NSString stringWithFormat:@"https://leetcode.com/problems/%@/description/",data[@"slug"] ?: @"daily-temperatures"];
      [view loadRequest:[NSURLRequest requestWithURL:[NSURL URLWithString:target]]];
    }
    if (tries % 40 == 39 && (e || [data[@"pending"] boolValue])) NSLog(@"Waiting at %@: %@ %@",view.URL,data,e.localizedDescription ?: @"");
    if (++tries < 260 && (e || [data[@"pending"] boolValue])) {
      dispatch_after(dispatch_time(DISPATCH_TIME_NOW,NSEC_PER_SEC/2),dispatch_get_main_queue(),^{inspect();});return;
    }
    if (e) NSLog(@"%@",e.localizedDescription);
    if(data) puts([[[NSString alloc] initWithData:[NSJSONSerialization dataWithJSONObject:data options:0 error:nil] encoding:NSUTF8StringEncoding] UTF8String]);
    exit(e || [data[@"pending"] boolValue] || ![data[@"nativeInserted"] boolValue] ? 1 : 0);
  }];
}
int main(int argc,const char *argv[]) {@autoreleasepool {
  [NSApplication sharedApplication]; [NSApp setActivationPolicy:NSApplicationActivationPolicyProhibited];
  // The test process has no Dock presence, visible window, or personal browser tabs.
  if (argc == 3 && strcmp(argv[1],"--local")==0) {
    WKWebViewConfiguration *config=[WKWebViewConfiguration new];
    if (@available(macOS 14.0,*)) config.preferences.inactiveSchedulingPolicy=WKInactiveSchedulingPolicyNone;
    config.websiteDataStore=[WKWebsiteDataStore nonPersistentDataStore];
    view=[[WKWebView alloc] initWithFrame:NSMakeRect(0,0,1100,750) configuration:config];
    [view loadRequest:[NSURLRequest requestWithURL:[NSURL URLWithString:[NSString stringWithUTF8String:argv[2]]]]];
    [NSApp run];
    return 0;
  }
  if (argc != 4) return 2;
  NSString *path=[[NSString stringWithUTF8String:argv[1]] stringByStandardizingPath];
  NSString *target=[NSString stringWithUTF8String:argv[2]];
  if(argc>3)testScript=[NSString stringWithContentsOfFile:[NSString stringWithUTF8String:argv[3]] encoding:NSUTF8StringEncoding error:nil];
  [WKWebExtension extensionWithResourceBaseURL:[NSURL fileURLWithPath:path isDirectory:YES] completionHandler:^(WKWebExtension *ext,NSError *err){
    if(!ext || ext.errors.count) {NSLog(@"%@",err ?: ext.errors);exit(2);}
    WKWebExtensionContext *ctx=[WKWebExtensionContext contextForExtension:ext];
    ctx.hasAccessToPrivateData=YES;testContext=ctx;
    for (WKWebExtensionMatchPattern *p in ext.requestedPermissionMatchPatterns)
      [ctx setPermissionStatus:WKWebExtensionContextPermissionStatusGrantedExplicitly forMatchPattern:p];
    for (NSString *p in ext.requestedPermissions)
      [ctx setPermissionStatus:WKWebExtensionContextPermissionStatusGrantedExplicitly forPermission:p];
    controller=[[WKWebExtensionController alloc] initWithConfiguration:[WKWebExtensionControllerConfiguration nonPersistentConfiguration]];
    NSError *error=nil;if(![controller loadExtensionContext:ctx error:&error]){NSLog(@"%@",error);exit(2);}
    BOOL dataset=[target isEqualToString:@"dataset-manager"];
    WKWebViewConfiguration *config=dataset ? ctx.webViewConfiguration : [WKWebViewConfiguration new];
    if (@available(macOS 14.0,*)) config.preferences.inactiveSchedulingPolicy=WKInactiveSchedulingPolicyNone;
    if (!dataset) config.websiteDataStore=[WKWebsiteDataStore nonPersistentDataStore];
    config.webExtensionController=controller;
    view=[[WKWebView alloc] initWithFrame:NSMakeRect(0,0,1100,750) configuration:config];
    win=[[NSWindow alloc] initWithContentRect:view.frame styleMask:NSWindowStyleMaskBorderless backing:NSBackingStoreBuffered defer:NO];win.contentView=view;
    qaTab=[FreeCodeTestTab new];[controller didOpenTab:qaTab];
    // WebKit needs an attached rendering surface for the live Monaco popup.
    // Zero opacity and an activation-prohibited process keep it off the desktop.
    win.alphaValue=0.0;win.ignoresMouseEvents=YES;win.excludedFromWindowsMenu=YES;
    win.collectionBehavior=NSWindowCollectionBehaviorIgnoresCycle | NSWindowCollectionBehaviorTransient;
    [win orderBack:nil];
    [win makeFirstResponder:view];
    [view loadRequest:[NSURLRequest requestWithURL:(dataset ? ctx.optionsPageURL : [NSURL URLWithString:target])]];
    dispatch_after(dispatch_time(DISPATCH_TIME_NOW,2*NSEC_PER_SEC),dispatch_get_main_queue(),^{inspect();});
  }];
  [NSApp run];return 0;
}}
