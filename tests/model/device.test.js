// Where the Home Screen note shows: an iPad or iPhone in a browser tab, and nowhere else.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inIOSTab } from '../../js/model/device.js';

const IPHONE = { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1', platform: 'iPhone', maxTouchPoints: 5 };
const OLD_IPAD = { userAgent: 'Mozilla/5.0 (iPad; CPU OS 12_4 like Mac OS X) AppleWebKit/605.1.15 Version/12.1 Mobile/15E148 Safari/604.1', platform: 'iPad', maxTouchPoints: 5 };
// An iPad asks for desktop sites by saying it is a Mac.
const IPAD = { userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15', platform: 'MacIntel', maxTouchPoints: 5 };
const MAC = { ...IPAD, maxTouchPoints: 0 };
const WINDOWS_TOUCH = { userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0 Safari/537.36', platform: 'Win32', maxTouchPoints: 10 };
const ANDROID = { userAgent: 'Mozilla/5.0 (Linux; Android 14) Chrome/130.0 Mobile Safari/537.36', platform: 'Linux armv81', maxTouchPoints: 5 };

test('an iPad or iPhone in a browser tab is told to use the Home Screen', () => {
  for (const nav of [IPHONE, OLD_IPAD, IPAD]) assert.equal(inIOSTab(nav), true, nav.userAgent);
  assert.equal(inIOSTab({ ...IPAD, standalone: false }), true);
});

test('the Home Screen app is never told, however it says it is one', () => {
  for (const nav of [IPHONE, OLD_IPAD, IPAD]) {
    assert.equal(inIOSTab({ ...nav, standalone: true }), false, nav.userAgent);
    assert.equal(inIOSTab(nav, true), false, nav.userAgent);
  }
});

test('a laptop, a touch laptop and an Android phone are never told', () => {
  for (const nav of [MAC, WINDOWS_TOUCH, ANDROID, {}]) assert.equal(inIOSTab(nav), false, nav.userAgent);
});
