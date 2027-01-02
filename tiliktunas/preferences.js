// Run before styles so a saved theme is applied on the first paint.
const TilikPreferences = (() => {
 const root = document.documentElement;
 const media = matchMedia('(prefers-color-scheme: dark)');
 const key = name => 'tiliktunas-' + name;

 function read(name) {
  try {
   return localStorage.getItem(key(name));
  } catch {
   return null;
  }
 }
 function save(name, value) {
  try {
   localStorage.setItem(key(name), value);
   return true;
  } catch {
   return false;
  }
 }

 function applyTheme(choice) {
  const theme = ['light', 'dark'].includes(choice) ? choice : 'system';
  const dark = theme === 'dark' || (theme === 'system' && media.matches);
  root.dataset.theme = dark ? 'dark' : 'light';
  root.dataset.appearance = theme;
  document.querySelector('meta[name="theme-color"]').content = dark ? '#0d1915' : '#10583d';
  const picker = document.getElementById('theme');
  if (picker) {
   picker.value = theme;
   picker.title = picker.getAttribute('aria-label') + ' · ' + picker.selectedOptions[0].text;
  }
 }

 // The query parameter also allows switching languages when site storage is blocked.
 const requested = new URL(location.href).searchParams.get('lang');
 const language = ['id', 'en'].includes(requested) ? requested : read('language');
 root.lang = language === 'en' ? 'en' : 'id';
 if (root.lang === 'en') document.title = 'TilikTunas · Identify a plant';
 applyTheme(read('theme'));
 media.addEventListener('change', () => {
  if (root.dataset.appearance === 'system') applyTheme('system');
 });
 window.addEventListener('storage', event => {
  if (event.key === key('theme') || event.key === null) applyTheme(read('theme'));
 });
 return {save, applyTheme};
})();

function tr(id, en) {
 return document.documentElement.lang === 'en' ? en : id;
}
function uiLocale() {
 return tr('id-ID', 'en-US');
}
