// The first visit: the full logo, Placido's hello with the three places to start, and two ways to skip ahead.
import { t } from '../strings.js';
import { esc } from './plan.js';
import { BOT } from './sheet.js';

const STEPS = [['kitchen', '#kitchen'], ['menu', '#food'], ['plan', '#plan']];

// A whole row is the link: its number in a circle, its title, a line under it and a chevron.
const stepHTML = ([key, href], i) => `<li><a class="stepto" href="${href}"><span class="num" aria-hidden="true">${i + 1}</span>
    <span class="what"><b>${esc(t('welcome.' + key))}</b><small>${esc(t(`welcome.${key}Note`))}</small></span><span class="chev" aria-hidden="true">›</span></a></li>`;

// homeScreen: on an iPad or iPhone in a browser tab, where it says to add the app to the Home Screen first.
// said: why the example couldn't be added, as HTML.
export function welcomeHTML({ homeScreen = false, said = '' } = {}) {
  return `<h1 class="lockup full">${BOT.replace('class="bot"', 'class="bot wm-bot"')}<span class="wm" aria-label="${esc(t('app.name'))}"><span class="wm-a" aria-hidden="true">${esc(t('app.wordmarkA'))}</span><span class="wm-b" aria-hidden="true">${esc(t('app.wordmarkB'))}</span></span>
    <small class="tag-line">${esc(t('app.sub'))}</small></h1>
  <div class="bubble hello"><p><b>${esc(t('welcome.hello'))}</b> ${esc(t('welcome.lead'))}</p>
    <ol class="steps">${STEPS.map(stepHTML).join('')}</ol></div>
  <div class="acts"><a class="btn secondary" href="#backup">${esc(t('welcome.load'))}</a>
    <button class="btn secondary" type="button" data-act="example">${esc(t('welcome.example'))}</button></div>
  <div id="welcomeStatus" class="status" role="status">${said}</div>
  ${homeScreen ? `<div class="aside"><p><b>${esc(t('welcome.home'))}</b></p><p>${esc(t('welcome.homeHow'))}</p></div>` : ''}`;
}
