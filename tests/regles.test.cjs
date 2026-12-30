// Tests des règles du calendrier : node tests/regles.test.cjs
const { chromium } = require('playwright');
const path = require('path');
const assert = require('assert');
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('dialog', d => d.accept());
  await page.goto('file://' + path.resolve(__dirname, '../www/index.html'));
  const ev = (f, ...a) => page.evaluate(f, ...a);
  let ok = 0; const t = async (nom, f) => { await f(); ok++; console.log('ok -', nom); };

  await t('cycle : semaine du 29/12/2025 = matin lun-jeu, semaine du 5/01 = après-midi lun-ven', async () => {
    const r = await ev(() => ['2026-01-01','2026-01-05','2026-01-08','2026-01-09','2026-01-12','2026-01-16','2026-01-17','2026-12-31'].map(s => shift(parse(s))));
    assert.deepStrictEqual(r, ['OFF','PM','PM','PM','AM','OFF','OFF','OFF']);
  });

  await t('fractionnement : 2e CFR refusé avant novembre, refusé si < 4,5 CPP jan-avr, accepté sinon', async () => {
    const r = await ev(() => {
      resetAll = resetAll; state = defaultState(); year = 2027; yd();
      const out = {};
      out.base = left('CFR');
      // 1er CFR posé en mars : OK
      out.first = canPlace('CFR', 1, '2027-03-01');
      yd().leaves['2027-03-01'] = {t:'CFR', q:1};
      out.nov_sans = canPlace('CFR', 1, '2027-11-03');
      // 4,5 CPP entre janvier et avril
      ['2027-01-04','2027-01-05','2027-01-06','2027-01-07'].forEach(d => yd().leaves[d] = {t:'CPP', q:1});
      yd().leaves['2027-02-01'] = {t:'CPP', q:.5};
      out.acquis = fracInfo().earned;
      out.oct = canPlace('CFR', 1, '2027-10-04');
      out.nov = canPlace('CFR', 1, '2027-11-03');
      out.leftAvec = left('CFR');
      return out;
    });
    assert.strictEqual(r.base, 1);
    assert.strictEqual(r.first, null);
    assert.match(r.nov_sans, /non acquis/);
    assert.strictEqual(r.acquis, true);
    assert.match(r.oct, /1er novembre/);
    assert.strictEqual(r.nov, null);
    assert.strictEqual(r.leftAvec, 1);
  });

  await t('CPP posés en mai ne comptent pas pour le fractionnement', async () => {
    const r = await ev(() => { state = defaultState(); year = 2027; yd();
      ['2027-05-03','2027-05-04','2027-05-05','2027-05-06','2027-05-10'].forEach(d => yd().leaves[d] = {t:'CPP', q:1});
      return fracInfo().earned; });
    assert.strictEqual(r, false);
  });

  await t('férié : seul un CPP, un seul par an, pas si marqué + RECUP', async () => {
    const r = await ev(() => { state = defaultState(); year = 2026; yd();
      const h = holidays(2026).filter(h => worked(h[0])).map(h => h[0]);
      const out = {h};
      out.cp5 = canPlace('CP5', 1, h[0]);
      out.cpp = canPlace('CPP', 1, h[0]);
      yd().leaves[h[0]] = {t:'CPP', q:1};
      out.second = canPlace('CPP', 1, h[1]);
      delete yd().leaves[h[0]];
      yd().hm[h[1]] = 'recup';
      out.recup = canPlace('CPP', 1, h[1]);
      return out; });
    assert.match(r.cp5, /seul un CPP/);
    assert.strictEqual(r.cpp, null);
    assert.match(r.second, /un seul congé sur férié/);
    assert.match(r.recup, /\+ RECUP/);
  });

  await t('saisie d’une période avec 2 fériés en CPP : un seul férié posé', async () => {
    const r = await ev(() => { state = defaultState(); year = 2026; yd(); render(false);
      // 1er au 15 mai 2026 : 1er mai (ven) et 8 mai (ven), Ascension 14 mai
      selected = range('2026-05-01','2026-05-15'); openModal(); ltype.value = 'CPP'; qtys(); lqty.value = '1'; saveDays();
      return Object.keys(yd().leaves).filter(d => holidayName(d)); });
    assert.strictEqual(r.length, 1);
  });

  await t('CET : report = restes CSUP+CFE+CFR+CAN+CETC (pas CPP, CP5, RECUP)', async () => {
    const r = await ev(() => { state = defaultState(); year = 2026; yd();
      const a = cetStart(2027);
      yd(2026).leaves['2026-01-05'] = {t:'CSUP', q:1};
      yd(2026).leaves['2026-01-06'] = {t:'CPP', q:1};
      const b = cetStart(2027);
      return {a, b}; });
    assert.strictEqual(+r.a.toFixed(2), +(4.5 + .5 + 1 + 3 + 5.03).toFixed(2));
    assert.strictEqual(+r.b.toFixed(2), +(3.5 + .5 + 1 + 3 + 5.03).toFixed(2));
  });

  await t('« annotation seulement » ne supprime plus les congés', async () => {
    const r = await ev(() => { state = defaultState(); year = 2026; yd(); render(false);
      yd().leaves['2026-02-02'] = {t:'CPP', q:1};
      selected = ['2026-02-02']; openModal(); ltype.value = 'NONE'; qtys(); comment.value = 'RDV'; saveDays();
      return [!!yd().leaves['2026-02-02'], yd().comments['2026-02-02']]; });
    assert.deepStrictEqual(r, [true, 'RDV']);
  });

  await t('RECUP : liée à un férié antérieur, férié verrouillé tant qu’elle existe, case de même taille', async () => {
    const r = await ev(() => { state = defaultState(); year = 2026; yd();
      const h = holidays(2026).filter(h => worked(h[0]))[0][0];
      yd().hm[h] = 'recup'; render(false);
      const pose = '2026-12-01';
      selected = [pose]; openModal(); ltype.value = 'RECUP'; qtys(); recupSource.value = h; saveDays();
      const placed = yd().leaves[pose];
      setHM(h, 'none');
      const still = yd().hm[h];
      const cell = document.querySelector(`.day[data-d="${pose}"]`), other = document.querySelector('.day[data-d="2026-12-02"]');
      return {placed, still, hR: cell.getBoundingClientRect().height, hO: other.getBoundingClientRect().height, h}; });
    assert.strictEqual(r.placed.t, 'RECUP');
    assert.strictEqual(r.placed.sourceHoliday, r.h);
    assert.strictEqual(r.still, 'recup');
    assert.strictEqual(r.hR, r.hO);
  });

  await t('import d’une sauvegarde de la version 1', async () => {
    const v1 = JSON.stringify({currentYear:2026, schoolZone:'B', schoolVacations:{}, years:{2026:{balances:{CPP:19,CP5:4,CSUP:4.5,CFE:.5,CFR:1,CAN:3,CETC:5.03},leaves:{'2026-03-02':{t:'CPP',q:1,detail:''}},comments:{'2026-03-03':'test'},hm:{}}, 2027:{balances:{CPP:19,CP5:4,CSUP:4.5,CFE:.5,CFR:1,CAN:3,CETC:5.03},leaves:{},comments:{},hm:{}}}});
    const r = await ev(txt => { importText(txt); return {zone: state.schoolZone, v: state.version, cpp: left('CPP', 2026), note: yd(2026).comments['2026-03-03'], adj: yd(2027).cetAdj}; }, v1);
    assert.deepStrictEqual(r, {zone:'B', v:2, cpp:18, note:'test', adj:0});
  });

  await t('les données du navigateur (version 1) sont reprises au chargement', async () => {
    const p2 = await browser.newPage();
    await p2.goto('file://' + path.resolve(__dirname, '../www/index.html'));
    await p2.evaluate(() => localStorage.setItem('conges2026_2035_fix_retirer_v1', JSON.stringify({currentYear:2028, years:{2028:{balances:{CPP:10},leaves:{},comments:{},hm:{}}}})));
    await p2.reload();
    const r = await p2.evaluate(() => [year, left('CPP', 2028)]);
    assert.deepStrictEqual(r, [2028, 10]);
    await p2.close();
  });

  await t('férié chômé affiché comme un jour de congé', async () => {
    const r = await ev(() => { state = defaultState(); year = 2026; yd();
      const h = holidays(2026).filter(h => worked(h[0]))[0][0];
      setHM(h, 'chome');
      const c = document.querySelector(`.day[data-d="${h}"]`);
      return [c.classList.contains('leave'), c.textContent.includes('Chômé')]; });
    assert.deepStrictEqual(r, [true, true]);
  });

  await t('dictée : dates et heures reconnues', async () => {
    const r = await ev(() => {
      const now = new Date(2026, 10, 16, 10);   // lundi 16 novembre 2026
      const cas = ['rendez-vous dentiste le 12 mars à 14h30', 'rendez-vous demain à 9 heures', 'rendez-vous garage après-demain à 10 h 15',
        'rdv mardi à 14 heures et demie', 'réunion lundi prochain à midi', 'rendez-vous le 3 décembre à 8h', 'rendez-vous le 1er janvier 2027',
        'médecin le 20 à 17:45', 'coiffeur le 10 à 11h', 'rendez-vous 05/12 à 15h', 'appeler la banque', 'rendez-vous le vingt-trois décembre à quinze heures'];
      return cas.map(c => { const p = parseVoice(c, now); return [p.date, p.time]; });
    });
    assert.deepStrictEqual(r, [
      ['2027-03-12','14:30'], ['2026-11-17','09:00'], ['2026-11-18','10:15'], ['2026-11-17','14:30'], ['2026-11-23','12:00'],
      ['2026-12-03','08:00'], ['2027-01-01',null], ['2026-11-20','17:45'], ['2026-12-10','11:00'], ['2026-12-05','15:00'], [null,null],
      ['2026-12-23','15:00']]);
  });

  await t('dictée : ouvre le jour avec l’annotation, Enregistrer la pose', async () => {
    const r = await ev(() => { state = defaultState(); year = 2026; yd(); render(false);
      yd().comments['2026-12-03'] = 'Ancienne note';
      onVoiceResult('rendez-vous dentiste le 3 décembre 2026 à 14h30');
      const open = [modal.style.display, selected.join(), comment.value, voiceField.hidden];
      saveDays();
      return {open, saved: yd().comments['2026-12-03']}; });
    assert.deepStrictEqual(r.open, ['flex', '2026-12-03', 'Ancienne note\n14h30 – Rendez-vous dentiste le 3 décembre 2026 à 14h30', false]);
    assert.strictEqual(r.saved, 'Ancienne note\n14h30 – Rendez-vous dentiste le 3 décembre 2026 à 14h30');
  });

  await t('résumé du mois : rendez-vous triés par jour puis par heure', async () => {
    const r = await ev(() => { state = defaultState(); year = 2026; yd();
      yd().comments['2026-06-15'] = '16h00 – Garage\n9h30 – Médecin';
      yd().comments['2026-06-03'] = 'Anniversaire Paul';
      yd().comments['2026-07-01'] = 'Hors mois';
      render(false);
      const btn = document.querySelectorAll('.rbtn')[5];
      const badge = btn.querySelector('.nb').textContent;
      btn.click();
      const lignes = [...document.querySelectorAll('#sumList .rligne')].map(x => x.textContent);
      return {badge, open: summary.style.display, lignes, jours: [...document.querySelectorAll('#sumList .rjour')].map(j => j.dataset.d)}; });
    assert.strictEqual(r.badge, '3');
    assert.strictEqual(r.open, 'flex');
    assert.deepStrictEqual(r.jours, ['2026-06-03', '2026-06-15']);
    assert.deepStrictEqual(r.lignes, ['Anniversaire Paul', '09h30Médecin', '16h00Garage']);
  });

  await t('agenda Google : événements, rappels, mise à jour et suppression', async () => {
    const p3 = await browser.newPage();
    p3.on('pageerror', e => errors.push(e.message));
    await p3.addInitScript(() => {
      let next = 100; window.envois = [];
      window.AndroidApp = { saveState: () => true, loadState: () => '',
        calendarSync: p => { const o = JSON.parse(p); envois.push(o);
          const ids = o.events.map(e => e.id || next++);
          setTimeout(() => calendarSyncDone(JSON.stringify({ok: true, date: o.date, ids, calendar: 'moi@gmail.com'})), 0); } };
    });
    await p3.goto('file://' + path.resolve(__dirname, '../www/index.html'));
    const r = await p3.evaluate(async () => {
      const attendre = () => new Promise(r => setTimeout(r, 20));
      year = 2026; yd(); render(false);
      selected = ['2026-12-03']; openModal();
      const bouton = !agendaBtn.hidden;
      comment.value = '14h30 – Dentiste\nAnniversaire Paul';
      syncAgendaFromModal(); await attendre();
      const e1 = envois[0], map1 = JSON.stringify(yd().agenda['2026-12-03']);
      // modification de l'annotation : mise à jour automatique, sans doublon
      selected = ['2026-12-03']; openModal(); comment.value = '15h00 – Dentiste'; saveDays(); await attendre();
      const e2 = envois[1];
      // effacer l'annotation : retire de l'agenda
      selected = ['2026-12-03']; openModal(); removeNote(); await attendre();
      return {bouton, e1, map1, e2, e3: envois[2], fin: yd().agenda['2026-12-03']};
    });
    await p3.close();
    assert.strictEqual(r.bouton, true);
    assert.deepStrictEqual(r.e1.events.map(e => [e.title, e.allDay, e.reminders]), [['Dentiste', false, [60, 1230]], ['Anniversaire Paul', true, [360]]]);
    assert.strictEqual(r.e1.events[0].start, new Date(2026, 11, 3, 14, 30).getTime());
    assert.strictEqual(r.map1, JSON.stringify([{t: '14h30 – Dentiste', id: 100}, {t: 'Anniversaire Paul', id: 101}]));
    assert.deepStrictEqual(r.e2.events.map(e => [e.id, e.title]), [[100, 'Dentiste']]);
    assert.deepStrictEqual(r.e2.remove, [101]);
    assert.deepStrictEqual([r.e3.events.length, r.e3.remove], [0, [100]]);
    assert.strictEqual(r.fin, undefined);
  });

  await t('agenda : bouton caché hors appli Android', async () => {
    const r = await ev(() => { selected = ['2026-12-03']; openModal(); const h = agendaBtn.hidden; cancelSel(); return h; });
    assert.strictEqual(r, true);
  });

  await t('sauvegarde auto : copie de secours après chaque modification, jamais d’un calendrier vide', async () => {
    const p4 = await browser.newPage();
    p4.on('pageerror', e => errors.push(e.message));
    p4.on('dialog', d => d.accept());
    await p4.addInitScript(() => {
      localStorage.clear();
      window.copies = []; let fichier = '';
      window.AndroidApp = { loadState: () => fichier, saveState: j => { fichier = j; return true; },
        autoBackup: j => copies.push(['auto', j]), backupNow: j => copies.push(['now', j]) };
    });
    await p4.goto('file://' + path.resolve(__dirname, '../www/index.html'));
    const r = await p4.evaluate(() => {
      const out = {};
      out.depart = copies.length;                       // calendrier vide : pas de copie
      year = 2026; selected = ['2026-03-02']; openModal(); comment.value = 'Note'; saveDays();
      out.apresNote = copies.map(c => c[0]);
      out.contenu = JSON.parse(copies.at(-1)[1]).years['2026'].comments['2026-03-02'];
      saveAll(); out.bouton = copies.at(-1)[0];
      backupDone('Téléchargements › Calendrier congés'); out.statut = saveStatus.textContent;
      backupDone(''); out.echec = saveStatus.textContent;
      const n = copies.length; resetAll(); out.apresReset = copies.length - n;
      return out;
    });
    await p4.close();
    assert.strictEqual(r.depart, 0);
    assert.deepStrictEqual(r.apresNote, ['auto']);
    assert.strictEqual(r.contenu, 'Note');
    assert.strictEqual(r.bouton, 'now');
    assert.match(r.statut, /^Sauvegarde automatique ✓ · copie de secours à \d\dh\d\d$/);
    assert.match(r.echec, /impossible/);
    assert.strictEqual(r.apresReset, 0);
  });

  await t('sauvegarde auto : données d’une version précédente recopiées dès l’ouverture', async () => {
    const p5 = await browser.newPage();
    p5.on('pageerror', e => errors.push(e.message));
    await p5.addInitScript(() => {
      window.copies = [];
      const ancien = JSON.stringify({version: 2, currentYear: 2026, years: {2026: {leaves: {'2026-02-02': {t: 'CPP', q: 1}}}}});
      window.AndroidApp = { loadState: () => ancien, saveState: () => true, autoBackup: j => copies.push(j), backupNow: j => copies.push(j) };
    });
    await p5.goto('file://' + path.resolve(__dirname, '../www/index.html'));
    const r = await p5.evaluate(() => copies.length && JSON.parse(copies[0]).years['2026'].leaves['2026-02-02'].t);
    await p5.close();
    assert.strictEqual(r, 'CPP');
  });

  await t('réglage du dossier de sauvegarde : affiché dans l’appli, choix et retour au dossier par défaut', async () => {
    const p6 = await browser.newPage();
    p6.on('pageerror', e => errors.push(e.message));
    await p6.addInitScript(() => {
      window.appels = [];
      const ancien = JSON.stringify({version: 2, years: {2026: {comments: {'2026-02-02': 'x'}}}});
      window.AndroidApp = { loadState: () => ancien, saveState: () => true, autoBackup: () => {}, backupNow: () => appels.push('copie'),
        backupFolder: () => JSON.stringify({name: 'Documents › Congés', custom: true}),
        chooseBackupFolder: () => { appels.push('choisir');
          setTimeout(() => { backupFolderChanged(JSON.stringify({name: 'Documents › Autre', custom: true})); backupRetry(); }, 0); },
        resetBackupFolder: () => { appels.push('défaut');
          setTimeout(() => backupFolderChanged(JSON.stringify({name: 'Téléchargements › Calendrier congés', custom: false})), 0); } };
    });
    await p6.goto('file://' + path.resolve(__dirname, '../www/index.html'));
    const r = await p6.evaluate(async () => {
      const attendre = () => new Promise(r => setTimeout(r, 20)), out = {};
      out.visible = !secSauve.hidden; out.depart = backupFolder.textContent; out.btnDefaut = !backupDefaultBtn.hidden;
      chooseBackupFolder(); await attendre(); out.choisi = backupFolder.textContent;
      backupDone('Documents › Autre'); out.derniere = backupLast.textContent;
      resetBackupFolder(); await attendre(); out.defaut = backupFolder.textContent; out.btnApres = !backupDefaultBtn.hidden;
      out.appels = appels;
      return out;
    });
    await p6.close();
    assert.strictEqual(r.visible, true);
    assert.strictEqual(r.depart, 'Documents › Congés');
    assert.strictEqual(r.btnDefaut, true);
    assert.strictEqual(r.choisi, 'Documents › Autre');
    assert.match(r.derniere, /^Dernière copie : \d\dh\d\d dans Documents › Autre$/);
    assert.strictEqual(r.defaut, 'Téléchargements › Calendrier congés');
    assert.strictEqual(r.btnApres, false);
    assert.deepStrictEqual(r.appels, ['choisir', 'copie', 'défaut']);
  });

  await t('résumé des jours restants : toujours dans la barre du haut, mis à jour à chaque pose', async () => {
    const r = await ev(() => {
      state = defaultState(); year = 2026; yd(); render(false);
      const lire = () => Object.fromEntries([...reste.querySelectorAll('.r:not(.mal)')].map(e => [e.children[0].textContent, e.children[1].textContent]));
      const out = {avant: lire(), dansHeader: !!document.querySelector('header #reste')};
      ['2026-02-02','2026-02-03'].forEach(d => yd().leaves[d] = {t:'CPP', q:1});
      yd().leaves['2026-03-02'] = {t:'CAN', q:4};
      render(false);
      out.apres = lire();
      out.neg = reste.querySelector('.r.neg')?.children[0].textContent;
      return out;
    });
    assert.strictEqual(r.dansHeader, true);
    assert.deepStrictEqual(r.avant, {'Reste 2026': '37,03', CPP: '19', CP5: '4', CSUP: '4,5', CFE: '0,5', CFR: '1', CAN: '3', CETC: '5,03'});
    assert.strictEqual(r.apres['Reste 2026'], '31,03');
    assert.strictEqual(r.apres.CPP, '17');
    assert.strictEqual(r.apres.CAN, '-1');
    assert.strictEqual(r.neg, 'CAN');
  });

  await t('arrêt maladie : jours en rouge (repos compris), congé recrédité, compteur annuel', async () => {
    const r = await ev(() => {
      state = defaultState(); year = 2026; yd(); yd().leaves['2026-11-12'] = {t:'CPP', q:1}; render(false);
      selected = range('2026-11-10', '2026-11-16'); openModal(); setSick(true);   // la confirmation est acceptée
      const out = {nb: sickDays(2026).length, cpp: left('CPP'), conge: yd().leaves['2026-11-12'],
        rouge: document.querySelector('.day[data-d="2026-11-14"]').classList.contains('maladie'),
        texte: document.querySelector('.day[data-d="2026-11-14"] .line.mal')?.textContent};
      selected = ['2026-11-16']; openModal(); out.retirerVisible = !unsickBtn.hidden; setSick(false);
      out.nbApres = sickDays(2026).length;
      out.chip = [...reste.querySelectorAll('.r.mal')].map(e => e.textContent);
      out.garde = hasData({years: {2026: {maladie: {'2026-01-05': 1}}}});
      return out;
    });
    assert.strictEqual(r.nb, 7);
    assert.strictEqual(r.cpp, 19);
    assert.strictEqual(r.conge, undefined);
    assert.strictEqual(r.rouge, true);
    assert.strictEqual(r.texte, 'Maladie');
    assert.strictEqual(r.retirerVisible, true);
    assert.strictEqual(r.nbApres, 6);
    assert.strictEqual(r.chip[1], 'Arrêt 20266 j');
    assert.strictEqual(r.garde, true);
  });

  await t('arrêt maladie : compteur de jours depuis le dernier arrêt', async () => {
    const r = await ev(() => {
      state = defaultState(); year = 2026; yd();
      const out = {aucun: sickInfo('2026-12-06')};
      ['2026-11-14','2026-11-15','2026-11-16'].forEach(d => yd().maladie[d] = 1);
      yd().maladie['2026-12-20'] = 1;   // arrêt futur : ne compte pas encore
      out.depuis = sickInfo('2026-12-06');
      out.enCours = sickInfo('2026-11-15');
      // arrêt sur deux années
      yd(2027).maladie = {'2027-01-01': 1}; state.years[2026].maladie['2026-12-31'] = 1;
      out.nouvelAn = sickInfo('2027-01-01');
      out.janvier = sickInfo('2027-01-31');
      return out;
    });
    assert.deepStrictEqual(r.aucun, {});
    assert.deepStrictEqual(r.depuis, {depuis: 20});
    assert.deepStrictEqual(r.enCours, {en: true, jour: 2});
    assert.deepStrictEqual(r.nouvelAn, {en: true, jour: 2});
    assert.deepStrictEqual(r.janvier, {depuis: 30});
  });

  await t('demi-poste : choix début / fin de poste, visible sur le calendrier, vert comme un congé', async () => {
    const r = await ev(() => {
      state = defaultState(); year = 2026; yd(); render(false);
      const out = {};
      selected = ['2026-11-18']; openModal();
      ltype.value = 'CPP'; qtys(); out.cacheComplet = partField.hidden;
      lqty.value = '0.5'; partVis(); out.visibleDemi = !partField.hidden;
      lpart.value = 'fin'; saveDays();
      out.stocke = yd().leaves['2026-11-18'];
      const c = document.querySelector('.day[data-d="2026-11-18"]');
      out.classes = ['leave', 'half', 'h-fin'].every(k => c.classList.contains(k));
      out.texte = [...c.querySelectorAll('.line')].map(e => e.textContent);
      selected = ['2026-11-18']; openModal(); out.rouvert = [lqty.value, lpart.value, !partField.hidden];
      cancelSel();
      return out;
    });
    assert.strictEqual(r.cacheComplet, true);
    assert.strictEqual(r.visibleDemi, true);
    assert.deepStrictEqual(r.stocke, {t: 'CPP', q: 0.5, detail: '', part: 'fin'});
    assert.strictEqual(r.classes, true);
    assert.deepStrictEqual(r.texte, ['CPP ½', 'Fin']);
    assert.deepStrictEqual(r.rouvert, ['0.5', 'fin', true]);
  });

  await t('widget : périodes de congés regroupées, rendez-vous triés, rien du passé', async () => {
    const r = await ev(() => {
      state = defaultState(); year = 2026; yd(); yd(2027);
      // jeu. 31/12 repos, 1er janvier repos : le congé continue d'une année sur l'autre
      ['2027-01-04','2027-01-05','2027-01-06'].forEach(d => yd(2027).leaves[d] = {t:'CPP', q:1});
      yd(2026).leaves['2026-03-02'] = {t:'CPP', q:1};
      yd(2027).leaves['2027-01-12'] = {t:'CSUP', q:.5, part:'fin'};
      yd(2027).maladie = {'2027-01-20': 1, '2027-01-21': 1};
      yd(2027).comments['2027-01-05'] = '16h – Garage\n9h30 – Dentiste';
      yd(2026).comments['2026-02-01'] = 'passé';
      return widgetData('2026-12-30');
    });
    assert.deepStrictEqual(r.conges.map(c => [c.a, c.b]), [['2027-01-04','2027-01-06'], ['2027-01-12','2027-01-12'], ['2027-01-20','2027-01-21']]);
    assert.match(r.conges[0].s, /^4 janv\. → 6 janv\. CPP$/);
    assert.match(r.conges[1].s, /CSUP ½ fin$/);
    assert.match(r.conges[2].s, /Maladie$/);
    assert.strictEqual(r.rdv.length, 2);
    assert.match(r.rdv[0].s, /9h30 Dentiste$/);
    assert.match(r.rdv[1].s, /16h00 Garage$|16h Garage$/);
  });

  await t('dictée d’un congé : type, période, demi-poste, arrêt ; un rendez-vous reste un rendez-vous', async () => {
    const r = await ev(() => {
      const now = new Date(2026, 11, 30), p = x => parseLeave(x, now);
      return {
        periode: p('Pose un congé CPP du 3 au 7 février'),
        aCheval: p('congé principal du 28 décembre au 2 janvier'),
        demi: p('demi-poste CSUP fin de poste le 12 janvier'),
        jours: p('un jour de congé du lundi au mercredi'),
        arret: p('arrêt maladie demain'),
        rdv: p('rendez-vous dentiste mardi à 14 h 30'),
        rdv2: p('rdv médecin pour maladie lundi'),
        cet: p('garage cet après-midi')
      };
    });
    assert.deepStrictEqual(r.periode, {maladie: false, type: 'CPP', q: 1, part: 'debut', a: '2027-02-03', b: '2027-02-07'});
    assert.deepStrictEqual([r.aCheval.a, r.aCheval.b], ['2026-12-28', '2027-01-02']);
    assert.deepStrictEqual(r.demi, {maladie: false, type: 'CSUP', q: .5, part: 'fin', a: '2027-01-12', b: '2027-01-12'});
    assert.deepStrictEqual([r.jours.type, r.jours.a, r.jours.b], [null, '2027-01-04', '2027-01-06']);
    assert.deepStrictEqual([r.arret.maladie, r.arret.a], [true, '2026-12-31']);
    assert.deepStrictEqual([r.rdv, r.rdv2, r.cet], [null, null, null]);
  });

  await t('dictée d’un congé : la saisie est pré-remplie puis enregistrée', async () => {
    const r = await ev(() => {
      state = defaultState(); year = 2027; yd(); render(false);
      onVoiceResult('demi-poste CPP fin de poste le 12 janvier 2027');
      const vu = [ltype.value, lqty.value, lpart.value, voiceDateBox.hidden];
      saveDays();
      return {vu, conge: yd().leaves['2027-01-12']};
    });
    assert.deepStrictEqual(r.vu, ['CPP', '0.5', 'fin', true]);
    assert.deepStrictEqual(r.conge, {t: 'CPP', q: .5, detail: '', part: 'fin'});
  });

  await t('mise à jour : copie de secours d’abord, page ouverte seulement après confirmation ; widget alimenté', async () => {
    const p7 = await browser.newPage();
    p7.on('pageerror', e => errors.push(e.message));
    const questions = [];
    p7.on('dialog', d => { questions.push(d.message()); d.accept(); });
    await p7.addInitScript(() => {
      window.appels = []; window.widget = null;
      const ancien = JSON.stringify({version: 2, years: {2027: {comments: {'2027-01-05': 'x'}}}});
      window.AndroidApp = { loadState: () => ancien, saveState: () => true, autoBackup: () => {},
        backupNow: () => { appels.push('copie'); setTimeout(() => backupDone(window.echec ? '' : 'Documents'), 0); },
        updateWidget: j => { widget = JSON.parse(j); }, appVersion: () => '2.0.11', openUpdate: () => appels.push('ouvrir') };
    });
    await p7.goto('file://' + path.resolve(__dirname, '../www/index.html'));
    const attendre = () => p7.waitForTimeout(50);
    await p7.evaluate(() => miseAJour()); await attendre();
    const ok1 = await p7.evaluate(() => ({appels: appels.slice(), widget}));
    await p7.evaluate(() => { appels.length = 0; window.echec = true; miseAJour(); }); await attendre();
    const ko = await p7.evaluate(() => appels.slice());
    await p7.close();
    assert.deepStrictEqual(ok1.appels, ['copie', 'ouvrir']);
    assert.match(questions[0], /Données copiées dans Documents[\s\S]*2\.0\.11/);
    assert.deepStrictEqual(ko, ['copie']);
    assert.match(questions[1], /échoué/);
    assert.ok(Array.isArray(ok1.widget.rdv) && Array.isArray(ok1.widget.conges));
  });

  await t('réglage du dossier de sauvegarde : caché dans le navigateur', async () => {
    assert.strictEqual(await ev(() => secSauve.hidden), true);
  });

  assert.deepStrictEqual(errors, []);
  console.log(ok + ' tests OK');
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
