import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';

// Pastille follows nobody: no telemetry, no analytics, no crash reporting. A dependency that does any
// of it fails this test, on every side: the npm packages (the palette, the core, the GNOME extension's
// vendored cipher, the tools) and the Swift packages of the Mac app.

const ROOT = join(import.meta.dirname, '..', '..');

/** npm packages that report how they or their app are used, or report crashes, to a server. */
const NPM_TELEMETRY = [
    /^@sentry\//, /^raven(-js)?$/, /^@bugsnag\//, /^bugsnag/, /^rollbar$/, /^@raygun/, /^raygun/, /^trackjs$/,
    /^@amplitude\//, /^amplitude-js$/, /^@segment\//, /^analytics-node$/, /^@rudderstack\//, /^@snowplow\//,
    /^mixpanel/, /^posthog/, /^@posthog\//, /^@datadog\//, /^dd-trace$/, /^newrelic$/, /^@newrelic\//,
    /^@opentelemetry\//, /^applicationinsights$/, /^@microsoft\/applicationinsights/, /^elastic-apm-node$/,
    /^@honeycombio\//, /^firebase$/, /^@firebase\/(analytics|performance)/, /^universal-analytics$/,
    /^react-ga4?$/, /^@vercel\/analytics$/, /^plausible-tracker$/, /^@aptabase\//, /^countly-sdk/,
    /^logrocket/, /^@fullstory\//, /^@hotjar\//, /^heap-api$/, /^@statsig\//, /^keen-tracking$/,
    /^@telemetrydeck\//, /^insights-js$/,
];

/** Swift packages of the same kind, by the address of their repository. */
const SWIFT_TELEMETRY = [
    /getsentry\//i, /firebase\//i, /mixpanel\//i, /posthog\//i, /amplitude\//i, /segmentio\//i, /microsoft\/appcenter/i,
    /bugsnag\//i, /datadog\//i, /telemetrydeck\//i, /aptabase\//i, /countly\//i, /newrelic\//i, /rollbar\//i,
    /instabug\//i, /heap\//i, /open-telemetry\//i, /embrace-io\//i,
];

/** The name of every package in an npm lockfile, the dependencies of dependencies included. */
function npmPackages(lockfile: string): string[] {
    const lock: unknown = JSON.parse(lockfile);
    if (typeof lock !== 'object' || lock === null || !('packages' in lock) || typeof lock.packages !== 'object' || lock.packages === null)
        throw new Error('package-lock.json has no "packages": lockfileVersion 2 or later is expected');
    return Object.keys(lock.packages).filter(path => path.includes('node_modules/')).map(path => path.slice(path.lastIndexOf('node_modules/') + 13));
}

/** The repository address of every package in a SwiftPM Package.resolved. */
function swiftPackages(resolved: string): string[] {
    const file: unknown = JSON.parse(resolved);
    if (typeof file !== 'object' || file === null || !('pins' in file) || !Array.isArray(file.pins))
        throw new Error('Package.resolved has no "pins": version 2 or later is expected');
    return file.pins.map((pin: unknown) => {
        if (typeof pin !== 'object' || pin === null || !('location' in pin) || typeof pin.location !== 'string')
            throw new Error(`a pin of Package.resolved has no location: ${JSON.stringify(pin)}`);
        return pin.location;
    });
}

const telemetry = (packages: string[], known: RegExp[]) => packages.filter(name => known.some(pattern => pattern.test(name)));

test('no npm package sends telemetry, analytics or crash reports', () => {
    assert.deepEqual(telemetry(npmPackages(readFileSync(join(ROOT, 'package-lock.json'), 'utf8')), NPM_TELEMETRY), []);
});

test('no Swift package of the Mac app sends telemetry, analytics or crash reports', () => {
    const packages = swiftPackages(readFileSync(join(ROOT, 'macos/Package.resolved'), 'utf8'));
    assert.ok(packages.some(location => location.includes('sparkle-project/Sparkle')), `read ${packages}`);
    assert.deepEqual(telemetry(packages, SWIFT_TELEMETRY), []);
});

test('a telemetry package, even deep in the tree, is caught', () => {
    const lock = JSON.stringify({lockfileVersion: 3, packages: {
        '': {}, 'node_modules/vite': {}, 'node_modules/vite/node_modules/@sentry/node': {}, 'node_modules/posthog-js': {},
    }});
    assert.deepEqual(telemetry(npmPackages(lock), NPM_TELEMETRY), ['@sentry/node', 'posthog-js']);
    const resolved = JSON.stringify({version: 2, pins: [
        {identity: 'sparkle', location: 'https://github.com/sparkle-project/Sparkle'},
        {identity: 'sentry-cocoa', location: 'https://github.com/getsentry/sentry-cocoa'},
    ]});
    assert.deepEqual(telemetry(swiftPackages(resolved), SWIFT_TELEMETRY), ['https://github.com/getsentry/sentry-cocoa']);
});
