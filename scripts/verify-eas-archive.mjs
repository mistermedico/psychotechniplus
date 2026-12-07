import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ignore from 'ignore';

const root = fileURLToPath(new URL('..', import.meta.url));
const rules = readFileSync(path.join(root, '.easignore'), 'utf8');
// EAS applies gitignore semantics both to copying untracked files and filtering its Git clone.
const archiveIgnore = ignore().add(rules);

test('EAS excludes generated root native projects while retaining local native-module source', () => {
  for (const file of [
    'ios/App/AppDelegate.mm',
    'ios/Pods/Manifest.lock',
    'android/app/build.gradle',
    'android/gradle/wrapper/gradle-wrapper.properties',
  ]) assert.equal(archiveIgnore.ignores(file), true, `Generated native project must remain excluded: ${file}`);

  for (const file of [
    'modules/local-storekit/expo-module.config.json',
    'modules/local-storekit/package.json',
    'modules/local-storekit/ios/StoreKitModule.swift',
    'modules/local-storekit/ios/StoreKitModule.podspec',
    'modules/local-storekit/ios/Support/EntitlementPolicy.swift',
    'modules/local-storekit/android/src/main/java/LocalModule.kt',
  ]) assert.equal(archiveIgnore.ignores(file), false, `Native module must be in the source archive: ${file}`);
});

test('the native-folder fix retains existing dependency, output and private-credential exclusions', () => {
  for (const file of [
    'node_modules/example/index.js', '.expo/settings.json', 'dist/index.html',
    'dist-dec7/index.html', 'build/artifact.zip', 'credentials.json',
    '.env', '.env.local', 'signing/key.p8', 'signing/certificate.p12',
    'signing/distribution.mobileprovision',
  ]) assert.equal(archiveIgnore.ignores(file), true, `Existing exclusion must remain effective: ${file}`);
});

function filesUnder(relative) {
  return readdirSync(path.join(root, relative), { withFileTypes: true }).flatMap((entry) => {
    const file = relative + '/' + entry.name;
    if (entry.isDirectory()) return ['node_modules', 'build', '.gradle'].includes(entry.name) ? [] : filesUnder(file);
    return entry.isFile() ? [file] : [];
  });
}

test('the actual local-module configuration and native implementation survive archive filtering', {
  skip: !existsSync(path.join(root, 'modules')),
}, () => {
  const files = filesUnder('modules');
  const configurations = files.filter((file) => file.endsWith('/expo-module.config.json'));
  assert.ok(configurations.length > 0, 'Local modules need discoverable Expo module metadata');
  for (const configFile of configurations) {
    const directory = path.posix.dirname(configFile);
    const config = JSON.parse(readFileSync(path.join(root, configFile), 'utf8'));
    assert.equal(archiveIgnore.ignores(configFile), false, configFile);
    if (!config.platforms?.some((p) => ['apple', 'ios'].includes(p))) continue;
    const apple = config.apple ?? config.ios;
    assert.ok(apple?.modules?.length > 0, `An iOS module class must be registered: ${configFile}`);
    const sources = files.filter((file) => file.startsWith(directory + '/') && /\.(swift|m|mm|h|podspec)$/.test(file));
    assert.ok(sources.some((file) => file.endsWith('.podspec')), `Podspec must exist: ${configFile}`);
    assert.ok(sources.some((file) => file.endsWith('.swift')), `Swift implementation must exist: ${configFile}`);
    for (const file of sources) assert.equal(archiveIgnore.ignores(file), false, file);
  }
});
