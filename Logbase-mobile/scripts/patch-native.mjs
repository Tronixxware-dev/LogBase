// Adds what the store apps need to the Android and iPhone projects that Capacitor creates (camera for the barcode scanner
// and product photos, and the answers the stores ask for). Safe to run again: it only adds what is missing.
// It runs by itself at the end of "npm run add:android", "npm run add:ios" and "npm run sync".
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

/* ---------------------------- Android ---------------------------- */
const manifestPath = join(root, 'android', 'app', 'src', 'main', 'AndroidManifest.xml');
if (existsSync(manifestPath)) {
  let xml = readFileSync(manifestPath, 'utf8');
  const lines = [
    ['android.permission.CAMERA', '<uses-permission android:name="android.permission.CAMERA" />'],
    ['android.hardware.camera"', '<uses-feature android:name="android.hardware.camera" android:required="false" />'],
    ['android.hardware.camera.autofocus', '<uses-feature android:name="android.hardware.camera.autofocus" android:required="false" />'],
    // Face / fingerprint check for the app lock
    ['android.permission.USE_BIOMETRIC', '<uses-permission android:name="android.permission.USE_BIOMETRIC" />'],
    // Speaking to Tronixx (the speech-recognition plugin adds RECORD_AUDIO itself; this lets Android 11+ find the phone's speech service)
    // Phone alerts (Android 13 and newer ask the person before showing them)
    ['android.permission.POST_NOTIFICATIONS', '<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />'],
    // A phone without a microphone can still install LogBase (the microphone is only for speaking a message)
    ['android.hardware.microphone', '<uses-feature android:name="android.hardware.microphone" android:required="false" />'],
    ['android.permission.RECORD_AUDIO', '<uses-permission android:name="android.permission.RECORD_AUDIO" />'],
    ['android.speech.RecognitionService', '<queries><intent><action android:name="android.speech.RecognitionService" /></intent></queries>'],
  ];
  const missing = lines.filter(([needle]) => !xml.includes(needle)).map(([, line]) => `    ${line}`);
  if (missing.length > 0) {
    xml = xml.replace('</manifest>', `${missing.join('\n')}\n</manifest>`);
    writeFileSync(manifestPath, xml);
    console.log(`Android: added ${missing.length} line(s) to AndroidManifest.xml`);
  } else {
    console.log('Android: AndroidManifest.xml already has the lines it needs');
  }
}

/* ----------------------------- iPhone ---------------------------- */
const plistPath = join(root, 'ios', 'App', 'App', 'Info.plist');
if (existsSync(plistPath)) {
  let plist = readFileSync(plistPath, 'utf8');
  const entries = [
    ['NSCameraUsageDescription', '<string>LogBase uses the camera to scan barcodes and to take photos of your products.</string>'],
    ['NSFaceIDUsageDescription', '<string>LogBase uses Face ID to unlock the app when you turn on the app lock.</string>'],
    ['NSMicrophoneUsageDescription', '<string>LogBase uses the microphone so you can speak to Tronixx instead of typing.</string>'],
    ['NSSpeechRecognitionUsageDescription', '<string>LogBase turns what you say to Tronixx into text so it can add your products.</string>'],
    ['NSPhotoLibraryUsageDescription', '<string>LogBase lets you choose photos of your products, your logo and your receipts.</string>'],
    // the app only uses the encryption that comes with iOS (HTTPS), so the export-compliance question is answered with "no"
    ['ITSAppUsesNonExemptEncryption', '<false/>'],
  ];
  const missing = entries.filter(([key]) => !plist.includes(`<key>${key}</key>`));
  if (missing.length > 0) {
    const block = missing.map(([key, value]) => `\t<key>${key}</key>\n\t${value}\n`).join('');
    const at = plist.lastIndexOf('</dict>');
    plist = `${plist.slice(0, at)}${block}${plist.slice(at)}`;
    writeFileSync(plistPath, plist);
    console.log(`iPhone: added ${missing.length} line(s) to Info.plist`);
  } else {
    console.log('iPhone: Info.plist already has them');
  }
}

// Phone alerts on iPhone: the app needs the Push Notifications entitlement (and the same capability switched on for the
// app's ID at developer.apple.com), and permission to wake up for them.
const entitlementsPath = join(root, 'ios', 'App', 'App', 'App.entitlements');
if (existsSync(plistPath)) {
  if (!existsSync(entitlementsPath)) {
    writeFileSync(
      entitlementsPath,
      '<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0">\n<dict>\n\t<key>aps-environment</key>\n\t<string>production</string>\n\t<key>com.apple.developer.associated-domains</key>\n\t<array>\n\t\t<string>webcredentials:mylogbase.com</string>\n\t</array>\n</dict>\n</plist>\n'
    );
    console.log('iPhone: created App.entitlements (push notifications, saved passwords)');
  }
  // saved passwords: lets the iPhone offer and save the website's logins inside the app (needs "Associated Domains" switched on for the app id in the Apple developer account)
  let ent = readFileSync(entitlementsPath, 'utf8');
  if (!ent.includes('com.apple.developer.associated-domains')) {
    const at = ent.lastIndexOf('</dict>');
    ent = `${ent.slice(0, at)}\t<key>com.apple.developer.associated-domains</key>\n\t<array>\n\t\t<string>webcredentials:mylogbase.com</string>\n\t</array>\n${ent.slice(at)}`;
    writeFileSync(entitlementsPath, ent);
    console.log('iPhone: added saved passwords (associated domain) to App.entitlements');
  }
  let p = readFileSync(plistPath, 'utf8');
  if (!p.includes('<key>UIBackgroundModes</key>')) {
    const at = p.lastIndexOf('</dict>');
    p = `${p.slice(0, at)}\t<key>UIBackgroundModes</key>\n\t<array>\n\t\t<string>remote-notification</string>\n\t</array>\n${p.slice(at)}`;
    writeFileSync(plistPath, p);
    console.log('iPhone: allowed the app to wake up for alerts');
  }
}
const pbxForPush = join(root, 'ios', 'App', 'App.xcodeproj', 'project.pbxproj');
if (existsSync(pbxForPush)) {
  const pbx = readFileSync(pbxForPush, 'utf8');
  if (!pbx.includes('CODE_SIGN_ENTITLEMENTS')) {
    // the app's own build settings (Debug and Release) are the ones that name the app's bundle id
    const next = pbx.replace(/(\t+)(PRODUCT_BUNDLE_IDENTIFIER = [^;]+;)/g, '$1CODE_SIGN_ENTITLEMENTS = App/App.entitlements;\n$1$2');
    if (next !== pbx) {
      writeFileSync(pbxForPush, next);
      console.log('iPhone: switched on the push notifications entitlement');
    }
  }
}

// Phone alerts on iPhone, part two: when Apple gives the phone its alert token (or refuses), the app's AppDelegate must pass the answer on
// to the push plugin. Capacitor's new project does not include these two functions, so without them the phone never hears back and
// the server never gets the phone (the plugin's own instructions say to add them). Safe to run again.
const appDelegatePath = join(root, 'ios', 'App', 'App', 'AppDelegate.swift');
if (existsSync(appDelegatePath)) {
  let swift = readFileSync(appDelegatePath, 'utf8');
  const crlfSwift = swift.includes('\r\n');
  if (crlfSwift) swift = swift.replace(/\r\n/g, '\n');
  if (!swift.includes('capacitorDidRegisterForRemoteNotifications')) {
    const at = swift.lastIndexOf('}');
    const add = `
    func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) {
        NotificationCenter.default.post(name: .capacitorDidRegisterForRemoteNotifications, object: deviceToken)
    }

    func application(_ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) {
        NotificationCenter.default.post(name: .capacitorDidFailToRegisterForRemoteNotifications, object: error)
    }
`;
    swift = `${swift.slice(0, at)}${add}${swift.slice(at)}`;
    writeFileSync(appDelegatePath, crlfSwift ? swift.replace(/\n/g, '\r\n') : swift);
    console.log('iPhone: AppDelegate now passes the alert token on to the push plugin');
  } else {
    console.log('iPhone: AppDelegate already passes the alert token on');
  }
}

// iPhone AND iPad (and Macs with Apple chips, which run iPad apps). The website inside the app is responsive, so it uses the
// wider layout on an iPad and on a Mac window. Two things must stay true for that to work well:
//  - the project targets both iPhone and iPad (TARGETED_DEVICE_FAMILY = "1,2", Capacitor's default), and
//  - the app is NOT set to "Requires full screen", so an iPad can use Split View and a Mac window can be resized.
const pbxPath = join(root, 'ios', 'App', 'App.xcodeproj', 'project.pbxproj');
if (existsSync(pbxPath)) {
  const pbx = readFileSync(pbxPath, 'utf8');
  if (/TARGETED_DEVICE_FAMILY = 1;/.test(pbx)) {
    writeFileSync(pbxPath, pbx.replace(/TARGETED_DEVICE_FAMILY = 1;/g, 'TARGETED_DEVICE_FAMILY = "1,2";'));
    console.log('iPhone: set the app to iPhone and iPad');
  } else {
    console.log('iPhone: the app is set to iPhone and iPad');
  }
}
if (existsSync(plistPath)) {
  const plist = readFileSync(plistPath, 'utf8');
  if (plist.includes('<key>UIRequiresFullScreen</key>')) {
    console.log('WARNING: Info.plist has UIRequiresFullScreen. Remove it, or the Mac window cannot be resized.');
  }
}

if (!existsSync(manifestPath) && !existsSync(plistPath)) {
  console.log('Nothing to patch yet: run "npm run add:android" (or add:ios) first.');
}
