// CI: Android release build tuning. Runs AFTER `expo prebuild --platform android` (like android-signing.js).
//  1. ABI: ship only arm64-v8a. 32-bit (armeabi-v7a) and emulator (x86 / x86_64) native code is left out.
//     One APK is produced: app-arm64-v8a-release.apk when ABI splits stay on, otherwise app-release.apk.
//  2. minSdkVersion 31 (Android 12). expo-build-properties writes this at prebuild; this script forces the
//     same value into gradle.properties so CI cannot ship a lower floor if the plugin output drifts.
//  3. R8 keep rules: R8 (code shrinking) used to be off because it removed an expo-modules method and the app
//     crashed on launch ("Cannot find native module 'ExpoSQLite'"). The native modules below are looked up by
//     name / reflection, so they are kept whole; everything else (Kotlin, AndroidX, unused library code) shrinks.
//     Resource shrinking stays off: alternate app icons and other resources looked up by name are easy to drop.
const fs = require('fs');
const path = require('path');

const MIN_SDK = 31;
const ABI = 'arm64-v8a';

function upsertProperty(text, key, value) {
  const line = `${key}=${value}`;
  const re = new RegExp(`^${key}=.*$`, 'm');
  if (re.test(text)) return text.replace(re, line);
  const trimmed = text.replace(/\s*$/, '');
  return `${trimmed}\n${line}\n`;
}

function applyAbiSplits(gradle) {
  const splits = `
    // ZYX abi splits
    splits {
        abi {
            enable true
            reset()
            include '${ABI}'
            universalApk false
        }
    }
`;
  if (gradle.includes('// ZYX abi splits')) {
    return gradle.replace(
      /\/\/ ZYX abi splits[\s\S]*?universalApk false\s*\n\s*\}\s*\n\s*\}/,
      splits.trim(),
    );
  }
  const m = gradle.match(/(^|\n)android\s*\{\n/);
  if (!m) throw new Error('build.gradle: android { block not found');
  return gradle.replace(m[0], m[0] + splits);
}

function applyNdkAbiFilter(gradle) {
  if (gradle.includes('// ZYX ndk abi')) return gradle;
  const block = `
        // ZYX ndk abi
        ndk {
            abiFilters '${ABI}'
        }
`;
  if (/defaultConfig\s*\{/.test(gradle)) {
    return gradle.replace(/defaultConfig\s*\{/, (m) => m + block);
  }
  throw new Error('build.gradle: defaultConfig { block not found');
}

function applyPackagingExcludes(gradle) {
  if (gradle.includes('// ZYX abi packaging')) return gradle;
  const block = `
    // ZYX abi packaging
    packaging {
        jniLibs {
            excludes += ['**/armeabi/**', '**/armeabi-v7a/**', '**/x86/**', '**/x86_64/**']
        }
    }
`;
  const m = gradle.match(/(^|\n)android\s*\{\n/);
  if (!m) throw new Error('build.gradle: android { block not found');
  return gradle.replace(m[0], m[0] + block);
}

const KEEP_RULES = `
# ---- ZYX keep rules (scripts/ci/android-release-tuning.js) ----
# Expo modules are found by name at runtime (ExpoSQLite went missing with R8 on, 2026)
-keep class expo.modules.** { *; }
-keep class host.exp.exponent.** { *; }
# React Native core and the native libraries this app uses (JSI / TurboModules / reflection)
-keep class com.facebook.react.** { *; }
-keep class com.facebook.hermes.** { *; }
-keep class com.facebook.jni.** { *; }
-keep class com.facebook.yoga.** { *; }
-keep class com.swmansion.** { *; }
-keep class com.reactnative.skia.** { *; }
-keep class org.reactnative.maskedview.** { *; }
-keep class com.reactnativecommunity.** { *; }
-keep class com.th3rdwave.safeareacontext.** { *; }
-keep class com.horcrux.svg.** { *; }
-keep class fr.greweb.reactnativeviewshot.** { *; }
-keep class io.sentry.** { *; }
-keep class androidx.media3.** { *; }
-keep class com.bumptech.glide.** { *; }
-dontwarn io.sentry.**
-dontwarn com.facebook.**
`;

function applyTuning(root = process.cwd()) {
  const android = path.join(root, 'android');
  const app = path.join(android, 'app');
  const gradleFile = path.join(app, 'build.gradle');
  const propsFile = path.join(android, 'gradle.properties');
  const rulesFile = path.join(app, 'proguard-rules.pro');

  let g = fs.readFileSync(gradleFile, 'utf8');
  g = applyAbiSplits(g);
  g = applyNdkAbiFilter(g);
  g = applyPackagingExcludes(g);
  fs.writeFileSync(gradleFile, g);

  let props = fs.existsSync(propsFile) ? fs.readFileSync(propsFile, 'utf8') : '';
  props = upsertProperty(props, 'android.minSdkVersion', String(MIN_SDK));
  props = upsertProperty(props, 'reactNativeArchitectures', ABI);
  props = upsertProperty(props, 'android.enableMinifyInReleaseBuilds', 'true');
  props = upsertProperty(props, 'expo.useLegacyPackaging', 'true');
  // Keep unused-resource shrinking off until a device build proves alternate icons survive.
  props = upsertProperty(props, 'android.enableShrinkResourcesInReleaseBuilds', 'false');
  fs.writeFileSync(propsFile, props);

  const old = fs.existsSync(rulesFile) ? fs.readFileSync(rulesFile, 'utf8') : '';
  if (!old.includes('ZYX keep rules')) {
    fs.writeFileSync(rulesFile, old + KEEP_RULES);
  }

  return {
    minSdk: MIN_SDK,
    abi: ABI,
    gradle: fs.readFileSync(gradleFile, 'utf8'),
    properties: fs.readFileSync(propsFile, 'utf8'),
    rules: fs.readFileSync(rulesFile, 'utf8'),
  };
}

function main() {
  const result = applyTuning();
  console.log(`ABI: ${result.abi} only`);
  console.log(`minSdkVersion: ${result.minSdk}`);
  console.log('R8 keep rules added');
}

if (require.main === module) {
  main();
}

module.exports = {
  MIN_SDK,
  ABI,
  KEEP_RULES,
  applyTuning,
  upsertProperty,
};
