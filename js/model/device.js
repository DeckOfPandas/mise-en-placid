// Whether this is an iPad or iPhone showing the app in a browser tab, where what's saved belongs to the tab's
// browser and not to the Home Screen app. An iPad says it is a Mac: only its touch screen tells them apart.
// nav: the navigator. standalone: whether the page says it is shown as an app of its own.
export function inIOSTab(nav, standalone = false) {
  const ios = /iPad|iPhone|iPod/.test(nav.userAgent || '') || (nav.platform === 'MacIntel' && nav.maxTouchPoints > 1);
  return ios && nav.standalone !== true && !standalone;
}
