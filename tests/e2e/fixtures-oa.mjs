/*!
 * Lumod — fixtures FICTIVES des fiches patient OrthoADVANCE (versions 1 et 2, secours), construites d'après la description.
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
// Aucune donnée réelle. Paramètres d'adresse de /fiche :
//   v=1 | 2 | fallback   version de l'interface
//   view=Clinique | Secrétariat (v1 ; v2 = Pro2)
//   civ, prenom, nom, age (texte « âge (date) »), color (vert, violet, rouge, gris, vide), cake=1
//   alerts=Allergie latex|Diabète…  (séparées par |), noagezone=1 (zone des alertes absente)
//   phone=1 (v2) : numéro dans un lien d'appel d'OrthoADVANCE + bouton « Appeler » réduit à une icône
// La page expose window.__fx.render(params) pour simuler un nouveau rendu Angular (changement de patient, alertes).

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function ficheHtml(q) {
  const p = Object.fromEntries(q.entries());
  const title = p.v === '2' ? 'Dossier patient - OA Pro2' : `Dossier patient - ${p.view || 'Clinique'}`;
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title>
<style>
body{margin:0;font:14px/1.5 Arial,sans-serif;background:#f4f4f4;color:#222}
#profile-top-bar,.profile-top-bar{display:flex;gap:16px;align-items:center;padding:10px 16px;color:#fff}
.user-color-vert{background:#3a7}.user-color-violet{background:#75a}.user-color-rouge{background:#c33}.user-color-gris{background:#777}
.user-title{font-size:18px;font-weight:bold;color:#fff;text-decoration:none}
#profile-top-bar-age a,.profile-top-bar-age{color:#fff;text-decoration:none;margin-right:4px}
.nav{display:flex;gap:8px;padding:8px 16px;background:#fff;border-bottom:1px solid #ddd}
.nav button{padding:6px 10px}
.zone{margin:16px;padding:16px;background:#fff;min-height:1400px}
.label-danger{background:#d9534f;color:#fff;padding:2px 6px;border-radius:3px;margin-right:4px;font-size:12px}
.bg-red-800{background:#991b1b}.text-white{color:#fff}.text-\\[10px\\]{font-size:10px}
.hidden{display:none}.flex{display:flex}.flex-wrap{flex-wrap:wrap}
</style></head><body><div id="app"></div>
<script>
window.__fx = {
  render(params) {
    const p = Object.assign({ v: '1', civ: 'Mme', prenom: 'Alice', nom: 'EXEMPLE', age: '39 ans et 9 mois (9 Janvier 1985)', color: 'vert', alerts: '' }, params || {});
    const alerts = p.alerts ? String(p.alerts).split('|').filter(Boolean) : [];
    const name = [p.civ, p.prenom, p.nom].filter(Boolean).join(' ');
    const cake = p.cake ? '<i class="fa fa-birthday-cake"></i> ' : '';
    const color = p.color ? 'user-color-' + p.color : '';
    const e = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    let html = '';
    window.__fx.clicks = window.__fx.clicks || 0;
    if (p.v === '1') {
      html = '<oa-user-profile-top><div id="profile-top-bar" class="' + color + '">'
        + '<a class="user-title" href="#!/users/123/profile">' + e(name) + '</a>'
        + '<span id="profile-top-bar-age"><a href="#!/users/123/edit"><enumerate-value><i class="fa fa-venus"></i></enumerate-value></a>'
        + '<a href="#!/users/123/edit">' + cake + e(p.age) + '</a></span></div></oa-user-profile-top>'
        + '<div class="nav"><button id="native-btn">Bouton OA</button></div>'
        + '<div class="zone">' + (p.noalertzone ? '' : '<oa-user-profile-clinique-display-alerts><div class="clinic-alerts" onclick="window.__fx.clicks++">'
        + alerts.map((a) => '<span class="label label-danger">' + e(a) + '</span>').join('')
        + '</div><div class="' + (alerts.length ? 'hidden' : '') + '">Aucune alerte clinique</div></oa-user-profile-clinique-display-alerts>')
        + '<p>Informations importantes : texte libre allergie latex (ne doit jamais être analysé).</p></div>';
    } else if (p.v === '2') {
      html = '<app-user-profile-bar><div class="profile-top-bar ' + color + '"><div class="profile-top-bar-infos">'
        + '<span class="user-title">' + e(name) + '</span>'
        + '<span class="profile-top-bar-age"><agi-enumerate-value><i class="pi pi-mars"></i></agi-enumerate-value>'
        + '<span class="age">' + cake + e(p.age) + '</span></span></div></div></app-user-profile-bar>'
        + '<div class="nav"><button id="native-btn">Bouton OA</button></div>'
        + '<div class="zone">' + (p.noalertzone ? '' : '<label>Alertes</label><app-user-edit-alertes><div class="flex flex-wrap">'
        + alerts.map((a) => '<span class="bg-red-800 text-white text-[10px]" onclick="window.__fx.clicks++">' + e(a) + '</span>').join('')
        + '</div></app-user-edit-alertes><i class="pi pi-bolt" title="Alerte clinique"></i>')
        + (p.phone ? '<div class="flex flex-wrap" id="coords"><a href="tel:+32 470 00 00 01" title="Portable" style="display:inline-flex;gap:4px"><i class="pi pi-mobile"></i>+32 470 00 00 01 </a></div>'
          + '<div id="actions"><a title="Appeler" href="tel:+32 470 00 00 01" style="display:inline-flex"><i class="pi pi-phone"></i></a></div>' : '')
        + '</div>';
    } else {
      html = '<div class="entete ' + color + '" style="padding:10px 16px;color:#fff"><div class="ligne"><span class="user-title">' + e(name) + '</span></div>'
        + '<div class="ligne"><span class="sexe">♀</span><span class="infos">' + e(p.age) + '</span></div></div><div class="zone"></div>';
    }
    document.getElementById('app').innerHTML = html; // page de test (fixture) : simule le rendu d'Angular
  },
};
window.__fx.render(${JSON.stringify(p)});
${p.bu ? "window.addEventListener('beforeunload', (e) => { e.preventDefault(); e.returnValue = ''; }); // modifications non enregistrées" : ''}
</script></body></html>`;
}
