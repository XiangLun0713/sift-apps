//! Alerts through Apple's UserNotifications framework. It works only from a signed app bundle.

use crate::{pr::PrRef, quiet};
use block2::{DynBlock, RcBlock};
use objc2::{
    AllocAnyThread, define_class, msg_send,
    rc::Retained,
    runtime::{Bool, NSObject, NSObjectProtocol, ProtocolObject},
};
use objc2_foundation::{NSArray, NSBundle, NSError, NSSet, NSString};
use objc2_user_notifications::*;
use std::sync::{OnceLock, mpsc};
use std::time::Duration;

type OnClick = Box<dyn Fn(PrRef, Option<Result<(), String>>) + Send + Sync>;
static ON_CLICK: OnceLock<OnClick> = OnceLock::new();
const CATEGORY: &str = "pr";
const LATER: &str = "later";
const LATER_SECONDS: f64 = 3600.0;

define_class!(
    #[unsafe(super(NSObject))]
    #[name = "SiftNotificationDelegate"]
    struct Delegate;

    unsafe impl NSObjectProtocol for Delegate {}

    unsafe impl UNUserNotificationCenterDelegate for Delegate {
        #[unsafe(method(userNotificationCenter:didReceiveNotificationResponse:withCompletionHandler:))]
        fn clicked(
            &self,
            _: &UNUserNotificationCenter,
            r: &UNNotificationResponse,
            done: &DynBlock<dyn Fn()>,
        ) {
            let request = r.notification().request();
            let link = request.identifier().to_string();
            let later = r.actionIdentifier().to_string() == LATER;
            if let (Some(pr), Some(on_click)) = (PrRef::parse(&link), ON_CLICK.get()) {
                on_click(pr, later.then(|| again_later(&request)));
            }
            done.call(());
        }

        #[unsafe(method(userNotificationCenter:willPresentNotification:withCompletionHandler:))]
        fn in_front(
            &self,
            _: &UNUserNotificationCenter,
            _: &UNNotification,
            done: &DynBlock<dyn Fn(UNNotificationPresentationOptions)>,
        ) {
            let list = UNNotificationPresentationOptions::List;
            done.call((if quiet::reviewing() {
                list
            } else {
                list | UNNotificationPresentationOptions::Banner
                    | UNNotificationPresentationOptions::Sound
            },));
        }
    }
);

/// Outside a bundle (`tauri dev`), the framework aborts the process.
fn center() -> Option<Retained<UNUserNotificationCenter>> {
    NSBundle::mainBundle().bundleIdentifier()?;
    Some(UNUserNotificationCenter::currentNotificationCenter())
}

/// macOS keeps the request, so the alert comes back even if Sift has quit.
fn again_later(request: &UNNotificationRequest) -> Result<(), String> {
    let center = center().ok_or("alerts need the built app")?;
    let trigger =
        UNTimeIntervalNotificationTrigger::triggerWithTimeInterval_repeats(LATER_SECONDS, false);
    let again = UNNotificationRequest::requestWithIdentifier_content_trigger(
        &request.identifier(),
        &request.content(),
        Some(&trigger),
    );
    // macOS answers on this same thread, so waiting for it here would block.
    center.addNotificationRequest_withCompletionHandler(&again, None);
    Ok(())
}

/// `on_click` gets the PR, and the outcome if "Remind me in an hour" was chosen.
pub fn setup(on_click: impl Fn(PrRef, Option<Result<(), String>>) + Send + Sync + 'static) {
    let Some(center) = center() else { return };
    let _ = ON_CLICK.set(Box::new(on_click));
    let delegate: Retained<Delegate> = unsafe { msg_send![Delegate::alloc(), init] };
    center.setDelegate(Some(ProtocolObject::from_ref(&*delegate)));
    // The centre keeps only a weak reference, and the delegate must live as long as the app.
    std::mem::forget(delegate);

    let later = UNNotificationAction::actionWithIdentifier_title_options(
        &NSString::from_str(LATER),
        &NSString::from_str("Remind me in an hour"),
        UNNotificationActionOptions::empty(),
    );
    let category = UNNotificationCategory::categoryWithIdentifier_actions_intentIdentifiers_options(
        &NSString::from_str(CATEGORY),
        &NSArray::from_retained_slice(&[later]),
        &NSArray::new(),
        UNNotificationCategoryOptions::empty(),
    );
    center.setNotificationCategories(&NSSet::from_retained_slice(&[category]));
    let asked = RcBlock::new(|_: Bool, _: *mut NSError| {});
    center.requestAuthorizationWithOptions_completionHandler(
        UNAuthorizationOptions::Alert | UNAuthorizationOptions::Sound,
        &asked,
    );
}

/// What macOS really allows, including what device management set.
pub fn permission() -> &'static str {
    let Some(center) = center() else {
        return "not in an app bundle";
    };
    let (tx, rx) = mpsc::channel();
    let got = RcBlock::new(move |s: std::ptr::NonNull<UNNotificationSettings>| {
        let _ = tx.send(unsafe { s.as_ref() }.authorizationStatus());
    });
    center.getNotificationSettingsWithCompletionHandler(&got);
    match rx.recv_timeout(Duration::from_secs(3)) {
        Ok(UNAuthorizationStatus::Authorized) => "allowed",
        Ok(UNAuthorizationStatus::Denied) => "denied",
        Ok(UNAuthorizationStatus::NotDetermined) => "not decided yet",
        Ok(_) => "limited",
        Err(_) => "unknown",
    }
}

/// The PR link is the alert's identifier, so a newer alert for the same PR replaces the older one.
pub fn show(pr: &PrRef, title: &str, subtitle: &str, body: &str) -> Result<(), String> {
    let center = center().ok_or("alerts need the built app")?;
    let content = UNMutableNotificationContent::new();
    content.setTitle(&NSString::from_str(title));
    content.setSubtitle(&NSString::from_str(subtitle));
    content.setBody(&NSString::from_str(body));
    content.setCategoryIdentifier(&NSString::from_str(CATEGORY));
    content.setSound(Some(&UNNotificationSound::defaultSound()));
    let request = UNNotificationRequest::requestWithIdentifier_content_trigger(
        &NSString::from_str(&pr.to_string()),
        &content,
        None,
    );
    let (tx, rx) = mpsc::channel();
    let added = RcBlock::new(move |e: *mut NSError| {
        let _ = tx.send(unsafe { e.as_ref() }.map(|e| e.localizedDescription().to_string()));
    });
    center.addNotificationRequest_withCompletionHandler(&request, Some(&added));
    match rx.recv_timeout(Duration::from_secs(3)) {
        Ok(None) => Ok(()),
        Ok(Some(e)) => Err(e),
        Err(_) => Err("macOS did not answer".into()),
    }
}
