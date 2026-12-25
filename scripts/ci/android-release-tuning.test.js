const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { describe, it } = require('node:test');
const { applyTuning, MIN_SDK, ABI } = require('./android-release-tuning');

function fakeAndroidProject() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'zyx-android-tune-'));
  const app = path.join(root, 'android', 'app');
  fs.mkdirSync(app, { recursive: true });
  fs.writeFileSync(
    path.join(app, 'build.gradle'),
    `android {
    defaultConfig {
        applicationId "com.mistyrinka.zyxfork"
    }
}
`,
  );
  fs.writeFileSync(
    path.join(root, 'android', 'gradle.properties'),
    'android.minSdkVersion=24\nreactNativeArchitectures=armeabi-v7a,arm64-v8a,x86,x86_64\n',
  );
  fs.writeFileSync(path.join(app, 'proguard-rules.pro'), '# expo\n');
  return root;
}

describe('android-release-tuning', () => {
  it('ships arm64-v8a only and raises minSdkVersion to 31', () => {
    const root = fakeAndroidProject();
    const result = applyTuning(root);
    assert.equal(MIN_SDK, 31);
    assert.equal(ABI, 'arm64-v8a');
    assert.match(result.gradle, /include 'arm64-v8a'/);
    assert.doesNotMatch(result.gradle, /include 'arm64-v8a', 'armeabi-v7a'/);
    assert.match(result.gradle, /abiFilters 'arm64-v8a'/);
    assert.match(result.gradle, /\*\*\/armeabi-v7a\/\*\*/);
    assert.match(result.properties, /^android\.minSdkVersion=31$/m);
    assert.match(result.properties, /^reactNativeArchitectures=arm64-v8a$/m);
    assert.match(result.properties, /^android\.enableMinifyInReleaseBuilds=true$/m);
    assert.match(result.properties, /^android\.enableShrinkResourcesInReleaseBuilds=false$/m);
    assert.match(result.rules, /ZYX keep rules/);
    assert.match(result.rules, /expo\.modules/);
  });

  it('is safe to run twice', () => {
    const root = fakeAndroidProject();
    applyTuning(root);
    const again = applyTuning(root);
    assert.equal((again.gradle.match(/ZYX abi splits/g) || []).length, 1);
    assert.equal((again.gradle.match(/ZYX ndk abi/g) || []).length, 1);
    assert.equal((again.rules.match(/ZYX keep rules/g) || []).length, 1);
  });
});
