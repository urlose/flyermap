// Worker app › Profil › "Meine Arbeit" (07.12.2026)
import { T } from './i18n.js';
Object.assign(T.de, {
  navEnd:'Ende der Route – alle Straßen geschafft',   // routes end where the last street is, not at the start (08.12.2026)
  myWork:'Meine Arbeit', myWorkSub:'Arbeitstage, Stunden und Orte', mwMonth:'Monat', mwAll:'Alle', mwHours:'Std. Arbeitszeit', mwKm:'gelaufen',
  mwNone:'Noch keine Arbeitstage. Nach deinem ersten „Feierabend“ steht der Tag hier.',
  mwNote:'Arbeitszeit = Beginn bis Feierabend minus Pause, wie sie auch der Admin sieht. Stimmt etwas nicht? Über „Hilfe“ melden.',
});
Object.assign(T.ru, {
  navEnd:'Конец маршрута — все улицы пройдены',
  myWork:'Моя работа', myWorkSub:'Рабочие дни, часы и места', mwMonth:'Месяц', mwAll:'Все', mwHours:'ч работы', mwKm:'пройдено',
  mwNone:'Рабочих дней пока нет. После первого «Feierabend» день появится здесь.',
  mwNote:'Рабочее время = от начала до «Feierabend» минус пауза — так же, как видит админ. Что-то не так? Напиши через «Помощь».',
});
Object.assign(T.en, {
  navEnd:'End of the route – all streets done',
  myWork:'My work', myWorkSub:'Working days, hours and places', mwMonth:'Month', mwAll:'All', mwHours:'h working time', mwKm:'walked',
  mwNone:'No working days yet. After your first “Feierabend” the day shows up here.',
  mwNote:'Working time = start to Feierabend minus breaks, the same as the admin sees it. Something wrong? Report it via “Help”.',
});

// compass button of a turnable map (12.12.2026)
Object.assign(T.de, { mapNorth:'Norden nach oben' });
Object.assign(T.ru, { mapNorth:'Север наверх' });
Object.assign(T.en, { mapNorth:'North up' });
// colleagues on the map (14.12.2026)
Object.assign(T.de, { teamNow:'gerade eben', teamAgo:'vor {n} Min.', teamPause:'Pause' });
Object.assign(T.ru, { teamNow:'только что', teamAgo:'{n} мин. назад', teamPause:'пауза' });
Object.assign(T.en, { teamNow:'just now', teamAgo:'{n} min ago', teamPause:'break' });
