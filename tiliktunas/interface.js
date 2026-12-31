// Translate only app-owned markup, before icons and user records are inserted.
(() => {
 const root = document.documentElement;
 if (root.lang === 'en') {
  for (const element of document.querySelectorAll('[data-en]')) {
   element.firstChild.nodeValue = element.firstChild.nodeValue.replace(/\S.*\S|\S/, () => element.dataset.en);
  }
  for (const attr of ['aria-label', 'title', 'alt', 'placeholder']) {
   const source = 'data-en-' + attr;
   for (const element of document.querySelectorAll('[' + source + ']')) {
    element.setAttribute(attr, element.getAttribute(source));
   }
  }
 }
 const theme = document.getElementById('theme');
 const language = document.getElementById('language');
 language.value = root.lang;
 language.title = tr('Bahasa · Bahasa Indonesia', 'Language · English');
 document.getElementById('languageCode').textContent = root.lang.toUpperCase();
 TilikPreferences.applyTheme(root.dataset.appearance);
 theme.addEventListener('change', () => {
  TilikPreferences.applyTheme(theme.value);
  TilikPreferences.save('theme', theme.value);
 });
 language.addEventListener('change', () => {
  if (language.value === root.lang) return;
  // Rebuild locale-dependent formatters and views at the same route.
  const scanning = !document.getElementById('segmenter').hidden ||
   (!document.getElementById('scanner').hidden && !document.getElementById('camera'));
  if (scanning && !confirm(tr(
   'Mengganti bahasa akan memuat ulang halaman. Pemindaian yang belum disimpan akan hilang. Lanjutkan?',
   'Changing the language reloads this page. Any unsaved scan will be lost. Continue?'
  ))) {
   language.value = root.lang;
   return;
  }
  const next = new URL(location.href);
  if (TilikPreferences.save('language', language.value)) next.searchParams.delete('lang');
  else next.searchParams.set('lang', language.value);
  if (next.href === location.href) location.reload();
  else location.replace(next.href);
 });
})();
