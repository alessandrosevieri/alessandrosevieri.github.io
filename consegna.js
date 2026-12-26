// CONSEGNA DELLE VERIFICHE: un solo file per tutte le app di scuola.
// Docente:   const url = consegna.completa(linkDellaVerifica)   aggiunge al link dove devono arrivare i risultati
//            consegna.avviso()                                  testo da mostrare vicino al pulsante del link
// Studente:  consegna.mostra(elemento, risultato)               pannello «Consegna al docente» a fine verifica
// risultato: { app, titolo, punti, max, righe: [[voce, punti, max, nota]], minuti, uscite, aperture, prova }
// Nessun nome resta sul dispositivo: nome e classe partono solo con la consegna.

const CHIAVE = 'docente.consegna', FERME = 'docente.inattesa', PAR = 'consegna';
const RE_MAIL = /^[^\s@<>()",;:?&]+@[^\s@<>()",;:?&]+\.[a-z]{2,}$/i, RE_FOGLIO = /^[\w-]{40,120}$/;
const b64 = (t) => btoa(String.fromCharCode(...new TextEncoder().encode(t))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const da64 = (t) => new TextDecoder().decode(Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)));
const leggi = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const scrivi = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
const pulito = (t, n) => String(t ?? '').replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, ' ').replace(/ {2,}/g, ' ').trim().slice(0, n);
const num = (x) => (Number.isFinite(+x) ? Math.round(+x * 10) / 10 : 0);

export const mailValida = (t) => RE_MAIL.test(String(t).trim());
/** accetta l'indirizzo completo dell'app web di Google oppure il solo codice */
export const codiceFoglio = (t) => { const s = String(t || '').trim(), m = s.match(/^https:\/\/script\.google\.com\/(?:a\/[^/]+\/)?macros\/s\/([\w-]+)\/exec$/); const c = m ? m[1] : s; return RE_FOGLIO.test(c) ? c : ''; };

function valida(o) { const mail = mailValida(o?.mail) ? String(o.mail).trim() : '', foglio = codiceFoglio(o?.foglio); return mail || foglio ? { mail, foglio } : null; }

/* ---------- docente ---------- */
export const impostazioni = () => valida(leggi(CHIAVE, null));
export const imposta = (o) => { const v = valida(o); if (!v) { try { localStorage.removeItem(CHIAVE); } catch { /* niente memoria */ } return null; } return scrivi(CHIAVE, v) ? v : null; };
export function completa(link) { const v = impostazioni(); if (!v) return String(link); const u = new URL(link, location.href); u.searchParams.set(PAR, b64(JSON.stringify([v.mail, v.foglio]))); return u.href; }
export function avviso() { const v = impostazioni(); if (!v) return 'Manca la tua email: i risultati non torneranno da soli. Scrivila nell\'Area docenti del portale, poi ricrea il link.'; return v.foglio ? 'I risultati arrivano nel tuo foglio Google.' : `I risultati arrivano a ${v.mail}.`; }

/* ---------- studente ---------- */
export function destinazione(indirizzo = location.href) { try { const p = new URL(indirizzo).searchParams.get(PAR); if (!p) return null; const [mail, foglio] = JSON.parse(da64(p)); return valida({ mail, foglio }); } catch { return null; } }

export function testo(r, chi) {
  const L = [`Verifica: ${pulito(r.app, 60)}`, r.titolo ? `Titolo: ${pulito(r.titolo, 80)}` : '', `Studente: ${pulito(chi.nome, 60)}`, `Classe: ${pulito(chi.classe, 20)}`, `Consegnata: ${pulito(chi.quando, 30)}`, `Punti: ${num(r.punti)} su ${num(r.max ?? 100)}`];
  for (const [v, p, m, n] of (r.righe || []).slice(0, 14)) L.push(`- ${pulito(v, 50)}: ${m == null ? pulito(p, 60) : `${num(p)} su ${num(m)}`}${n ? ` (${pulito(n, 70)})` : ''}`);
  if (r.minuti != null) L.push(`Durata: ${num(r.minuti)} minuti`);
  if (r.uscite != null) L.push(`Uscite dalla pagina: ${num(r.uscite)}`);
  if (r.aperture > 1) L.push(`Attenzione: prova aperta ${num(r.aperture)} volte`);
  return L.filter(Boolean).join('\n');
}
async function impronta(t) { const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('officina|' + t.replace(/\s+/g, '')))); return [...h.slice(0, 5)].map((x) => x.toString(16).padStart(2, '0')).join('').toUpperCase(); }
export const firmato = async (t) => `${t}\nCodice di controllo: ${await impronta(t)}`;
/** 'ok', 'cambiato' oppure 'assente'. Scopre le modifiche fatte a mano, non chi sa leggere il programma. */
export async function controlla(mail) {
  const t = String(mail).replace(/\u00a0/g, ' ').replace(/^[ \t]*>+ ?/gm, ''), i = t.indexOf('Verifica: '), m = t.slice(i).match(/([\s\S]*?)Codice di controllo:\s*([0-9A-F]{10})/i);
  if (i < 0 || !m) return 'assente'; return (await impronta(m[1])) === m[2].toUpperCase() ? 'ok' : 'cambiato';
}
export const oggetto = (r, chi) => `[Verifica] ${pulito(r.app, 40)} - ${pulito(chi.classe, 20)} - ${pulito(chi.nome, 60)} - ${num(r.punti)}/${num(r.max ?? 100)}`;

async function spedisci(foglio, dati) {
  const locale = !location.hostname.endsWith('.github.io');   // in prova non si tocca il foglio vero
  const r = await fetch(locale ? '/foglio-prova' : `https://script.google.com/macros/s/${foglio}/exec`, { method: 'POST', credentials: 'omit', body: JSON.stringify(dati), signal: AbortSignal.timeout?.(25000) });
  if ((await r.json()).ricevuta !== dati.id) throw new Error('non confermata');
}
async function svuota() {   // le consegne rimaste senza rete ripartono alla visita dopo
  for (const x of leggi(FERME, [])) { try { await spedisci(x.foglio, x.dati); scrivi(FERME, leggi(FERME, []).filter((y) => y.dati.id !== x.dati.id)); } catch { break; } }
}

const STILE = `.cns{box-sizing:border-box;margin:16px 0;padding:18px;border:2px solid #1f6f8b;border-radius:14px;background:#fff;color:#1b2023;font:16px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;text-align:left}.cns *{box-sizing:border-box;font-family:inherit}.cns h2{margin:0 0 4px;font-size:20px;line-height:1.25;color:#1b2023}.cns p{margin:0 0 12px;color:#434b50}.cns label{display:block;margin:0 0 10px;font-weight:600;color:#1b2023}.cns input{display:block;width:100%;min-height:46px;margin-top:4px;padding:9px 12px;border:1.5px solid #7b858a;border-radius:9px;background:#fff;color:#1b2023;font-size:16px;font-weight:400}.cns .due{display:grid;grid-template-columns:2fr 1fr;gap:10px}.cns button,.cns a.b{display:block;width:100%;min-height:48px;margin:0 0 8px;padding:12px 14px;border:1.5px solid #1f6f8b;border-radius:10px;background:#fff;color:#14566d;font-size:16px;font-weight:700;line-height:1.25;text-align:center;text-decoration:none;cursor:pointer}.cns .p,.cns a.p{background:#14566d;color:#fff}.cns button:disabled{opacity:.6}.cns .e{margin:6px 0 0;font-weight:600}.cns .no{color:#9b2c22}.cns .si{color:#1c6b42}.cns :focus-visible{outline:3px solid #f29a2e;outline-offset:2px}.cns [hidden]{display:none!important}@media print{.cns{display:none}}`;

/** Pannello per lo studente. Senza destinazione nel link (per esempio con un codice scritto a mano) chiede l'email del docente. */
export function mostra(dove, r) {
  if (!document.getElementById('cns-stile')) { const s = document.createElement('style'); s.id = 'cns-stile'; s.textContent = STILE; document.head.append(s); }
  let d = destinazione(); const id = [...crypto.getRandomValues(new Uint8Array(8))].map((x) => x.toString(16).padStart(2, '0')).join(''); let quando = '', fatta = false;
  const c = document.createElement('section'); c.className = 'cns'; c.setAttribute('aria-label', 'Consegna al docente');
  c.innerHTML = `<h2>Consegna al docente</h2><p class="d"></p><div class="due"><label>Nome e cognome<input data-n maxlength="60" autocomplete="off"></label><label>Classe<input data-c maxlength="20" autocomplete="off"></label></div><label data-ml hidden>Email del docente<input data-m type="email" maxlength="90" autocomplete="off" autocapitalize="none"></label><button type="button" class="p" data-v></button><div class="posta" hidden><p>Scegli come mandarlo. Nel messaggio è già tutto scritto: <b>devi solo premere Invia</b>.</p><a class="b p" data-a>Apri la mia posta</a><a class="b" data-g target="_blank" rel="noopener">Apri in Gmail</a></div><button type="button" data-k hidden>Copia il risultato</button><p class="e" role="status"></p>`;
  const q = (s) => c.querySelector(s), dici = (t, k = '') => { const e = q('.e'); e.textContent = t; e.className = 'e ' + k; };
  const titola = () => { q('.d').textContent = d?.foglio ? 'Scrivi nome e classe, poi premi Consegna. Il risultato parte da solo.' : d ? `Il risultato va a ${d.mail}. Scrivi nome e classe, poi prepara il messaggio.` : 'Scrivi nome, classe ed email del docente, poi prepara il messaggio.'; q('[data-v]').textContent = d?.foglio ? 'Consegna' : 'Prepara il messaggio'; q('[data-ml]').hidden = !!d; };
  const chi = () => ({ nome: q('[data-n]').value, classe: q('[data-c]').value, quando });
  const posta = async () => { const o = oggetto(r, chi()), t = await firmato(testo(r, chi())), m = encodeURIComponent; q('[data-a]').href = `mailto:${d.mail.split('@').map(m).join('@')}?subject=${m(o)}&body=${m(t.replace(/\n/g, '\r\n'))}`; q('[data-g]').href = `https://mail.google.com/mail/?view=cm&fs=1&to=${m(d.mail)}&su=${m(o)}&body=${m(t)}`; q('.posta').hidden = false; };
  q('[data-v]').onclick = async () => {
    if (!pulito(q('[data-n]').value, 60) || !pulito(q('[data-c]').value, 20)) { dici('Scrivi nome e classe.', 'no'); q(pulito(q('[data-n]').value, 60) ? '[data-c]' : '[data-n]').focus(); return; }
    if (!d) { const m = q('[data-m]').value.trim(); if (!mailValida(m)) { dici('Controlla l\'email del docente.', 'no'); q('[data-m]').focus(); return; } d = { mail: m, foglio: '' }; titola(); }
    quando ||= new Date().toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' }); q('[data-k]').hidden = false;
    if (!d.foglio) { await posta(); dici(''); return; }
    const b = q('[data-v]'); b.disabled = true; b.textContent = 'Consegno…'; dici('');
    const T = testo(r, chi()), dati = { tipo: 'verifica', id, app: pulito(r.app, 60), titolo: pulito(r.titolo, 80), nome: pulito(chi().nome, 60), classe: pulito(chi().classe, 20), punti: num(r.punti), max: num(r.max ?? 100), minuti: r.minuti == null ? '' : num(r.minuti), uscite: r.uscite == null ? '' : num(r.uscite), aperture: num(r.aperture || 1), dettagli: T.split('\n').filter((x) => x.startsWith('- ')).join('\n'), prova: pulito(r.prova, 60) };
    try { await spedisci(d.foglio, dati); fatta = true; b.textContent = 'Consegnata'; q('[data-n]').disabled = q('[data-c]').disabled = true; dici('Consegnata: il docente l\'ha ricevuta.', 'si'); }
    catch { const F = leggi(FERME, []).filter((x) => x.dati.id !== id); scrivi(FERME, [...F, { foglio: d.foglio, dati }].slice(-20)); b.disabled = false; b.textContent = 'Riprova'; if (d.mail) await posta(); dici(`Non è ancora arrivata: controlla la rete e premi Riprova.${d.mail ? ' Oppure mandala per posta.' : ' Avvisa il docente prima di uscire.'}`, 'no'); }
    if (fatta) scrivi(FERME, leggi(FERME, []).filter((x) => x.dati.id !== id));
  };
  q('[data-k]').onclick = async (e) => { const t = await firmato(testo(r, chi())); try { await navigator.clipboard.writeText(t); e.target.textContent = 'Copiato'; } catch { prompt('Copia il risultato:', t); } };
  c.addEventListener('input', () => { q('.posta').hidden = true; });
  titola(); dove.append(c); return c;
}
if (typeof window !== 'undefined') svuota();
