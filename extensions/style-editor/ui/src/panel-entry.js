import EN from '../../../../locales/en-US.json' with { type: 'json' };
// The editor retains its plugin variation URL while the document stays open.
// Resolve only the frontend release once per opening; never query the document.
(async () => {
  try {
    const response = await fetch('panel/current.json', { cache: 'no-store' });
    if (!response.ok) throw Error('Release unavailable');
    const release = await response.json();
    if (!/^[a-f0-9]{16}$/.test(release.revision) || release.url !== `panel-${release.revision}.html`) throw Error('Invalid release');
    location.replace(release.url + location.search + location.hash);
  } catch {
    document.body.textContent = EN['errors.panelRelease'];
  }
})();
