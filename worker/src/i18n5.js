// Companies: registration, company code, company settings, AVV
import { T } from './i18n.js';
Object.assign(T.de, {
  copy:'Kopieren', copied:'Kopiert', mustTitle:'Pflichtgebiete', mustHint:'Hier wird auf jeden Fall verteilt – zusätzlich zur normalen Route ab dem Startpunkt. Die Briefkästen zählen zur Flyerzahl.', mustAdd:'Gebiet einzeichnen', mustN:'Gebiet {n}', mustMb:'≈ {mb} Briefkästen', mustSum:'{n} · ≈ {mb} Briefkästen', mustDrawHint:'Tippe Punkte auf die Karte – Punkte lassen sich verschieben', mustCorners:'{n} Ecken (mind. 3)', mustUndo:'Rückgängig', mustTooMany:'Die Pflichtgebiete haben ≈ {mb} Briefkästen, aber nur {f} Flyer. Mehr Flyer eingeben oder ein Gebiet verkleinern.', mustDone:'Fertig', handoverHint:'Willkommen! Bitte trage deinen Namen, deine Handynummer und die Städte ein, in denen du arbeiten kannst, und tippe auf „Speichern“.', handoverPhone:'Deine Handynummer', e_phone_taken:'Diese Nummer ist schon bei FlyerMap registriert.', e_phone_invalid:'Bitte eine deutsche Handynummer eingeben.', loginLink:'Login-Link zum Weitergeben', loginLinkHint:'Wer diesen Link öffnet, ist in diesem Konto angemeldet. Nur an die Person schicken, für die das Konto ist.',
  newUserQ:'Wie möchtest du FlyerMap nutzen?', newUserWorker:'Ich verteile Flyer', newUserWorkerSub:'Du hast einen Firmencode oder Link von deiner Firma.',
  newUserFirm:'Ich registriere meine Firma', newUserFirmSub:'Du planst Aufträge und teilst Verteiler ein.',
  firmRegTitle:'Firma registrieren', firmRegHint:'Diese Angaben sehen deine Verteiler in der Datenschutzerklärung: deine Firma ist für ihre Daten verantwortlich.', firmRegBtn:'Firma registrieren',
  fmName:'Firmenname mit Rechtsform', fmNamePh:'z. B. Muster Prospektverteilung GmbH', fmStreet:'Straße und Hausnummer', fmZip:'PLZ', fmCity:'Ort',
  fmRep:'Vertreten durch', fmRepPh:'Geschäftsführer/in oder Inhaber/in', fmEmail:'E-Mail für Datenschutzfragen', fmPhone:'Telefon (optional)',
  fmDpo:'Datenschutzbeauftragte/r (optional)', fmDpoPh:'Name und Kontakt', fmWorksCouncil:'Wir haben einen Betriebsrat',
  fmAvvAccept:'Ich nehme für die Firma den Vertrag zur Auftragsverarbeitung (AVV) an.', fmAvvRead:'AVV lesen', avvTitle:'Vertrag zur Auftragsverarbeitung (AVV)',
  firm:'Firma', firmMissing:'Bitte Firmendaten eintragen – sie erscheinen in der Datenschutzerklärung deiner Verteiler.', firmAvvMissing:'Bitte den Vertrag zur Auftragsverarbeitung (AVV) annehmen.',
  firmCode:'Firmencode für Verteiler', firmCodeHint:'Neue Verteiler geben diesen Code bei der Registrierung ein oder öffnen den Link.',
  firmInviteText:'Registriere dich bei FlyerMap für {firm}: {link} – Firmencode: {code}',
  avvAccepted:'AVV angenommen am {d} ({v})', avvNotAccepted:'AVV noch nicht angenommen', firmEdit:'Firmendaten bearbeiten', firmNewCode:'Neuer Code',
  firmNewCodeQ:'Der alte Code und Link funktionieren danach nicht mehr. Bereits registrierte Verteiler bleiben.',
  joinCode:'Firmencode', joinCodeHint:'8 Zeichen – bekommst du von deiner Firma (oder öffne ihren Link).', joinCodeOk:'Firma: {name}', joinCodeBad:'Code unbekannt',
  myFirm:'Firma',
  e_company_name_required:'Bitte den Firmennamen eingeben.', e_company_street_required:'Bitte Straße und Hausnummer eingeben.', e_company_zip_required:'Bitte eine 5-stellige PLZ eingeben.',
  e_company_city_required:'Bitte den Ort eingeben.', e_company_rep_required:'Bitte angeben, wer die Firma vertritt.', e_company_email_required:'Bitte eine gültige E-Mail-Adresse eingeben.',
  e_avv_required:'Bitte den AVV annehmen.', e_avv_outdated:'Der AVV wurde geändert – bitte App neu laden.', e_code_invalid:'Firmencode unbekannt. Bitte bei deiner Firma nachfragen.',
  e_phone_other_company:'Diese Nummer ist schon bei einer anderen Firma registriert.', e_already_admin:'Du bist schon Admin einer Firma.',
  offersQ:'Jobangebote von anderen Firmen?', offersYes:'Ja, ich möchte Jobangebote bekommen', offersNo:'Nein, danke', offersQSub:'Andere Firmen in FlyerMap sehen dann deinen Namen, deine Städte und deine Telefonnummer und können dir Arbeit anbieten – keine Standorte und keine Arbeitstage. Jederzeit im Profil abwählbar.',
  offersOptIn:'Ich möchte auch Jobangebote von anderen Firmen bekommen (freiwillig).', offersOptInSub:'Dann sehen andere Firmen in FlyerMap deinen Namen, deine Städte und deine Telefonnummer – keine Standorte und keine Arbeitstage. Jederzeit im Profil abwählbar.',
  poolTitle:'Verteiler anderer Firmen (offen für Angebote)', poolHint:'Diese Verteiler haben eingewilligt, Jobangebote von anderen Firmen zu bekommen.', poolNone:'Zurzeit niemand.', poolMsg:'Hallo, wir haben dich über FlyerMap gefunden und hätten Arbeit für dich.',
  master:'Plattform – alle Firmen', msCompanies:'Firmen', msWorkers:'Verteiler', msOpen:'Offen für Angebote', msNoName:'(ohne Namen)', msNoAvv:'AVV fehlt', msNoData:'Keine Firmendaten', msNone:'Keine Firmen',
  msCounts:'{a} Admin · {w} Verteiler · {o} Aufträge', msLast:'zuletzt aktiv {a}', msSearch:'Name, Telefon oder Firma', msOffersOk:'offen für Angebote',
  msMasters:'Master-Admins', msYou:'du', msRemove:'Entfernen', msRemoveQ:'Diese Person verliert den Zugriff auf alle Firmen.', msInvited:'eingeladen', msAdd:'Master-Admin hinzufügen',
  msAddHint:'Telefonnummer oder E-Mail eines bestehenden FlyerMap-Kontos.', msNoAccount:'Zu dieser Nummer bzw. E-Mail gibt es noch kein Konto. Die Person muss sich zuerst einmal anmelden.', msBadIdent:'Bitte Telefonnummer oder E-Mail eingeben.', msAdded:'Hinzugefügt', msInvitedToast:'Eingeladen – gilt beim ersten Login',
});
Object.assign(T.ru, {
  copy:'Копировать', copied:'Скопировано', mustTitle:'Обязательные участки', mustHint:'Здесь раздать обязательно — в дополнение к обычному маршруту от точки старта. Ящики засчитываются в число флаеров.', mustAdd:'Обвести участок', mustN:'Участок {n}', mustMb:'≈ {mb} ящиков', mustSum:'{n} · ≈ {mb} ящиков', mustDrawHint:'Ставьте точки на карте — их можно двигать', mustCorners:'{n} углов (мин. 3)', mustUndo:'Отменить', mustTooMany:'В обязательных участках ≈ {mb} ящиков, а флаеров только {f}. Увеличьте число флаеров или уменьшите участок.', mustDone:'Готово', handoverHint:'Добро пожаловать! Впишите своё имя, номер мобильного и города, где можете работать, и нажмите «Сохранить».', handoverPhone:'Ваш мобильный номер', e_phone_taken:'Этот номер уже зарегистрирован в FlyerMap.', e_phone_invalid:'Введите немецкий мобильный номер.', loginLink:'Ссылка для входа (передать)', loginLinkHint:'Кто откроет эту ссылку, войдёт в этот аккаунт. Отправляйте только тому, для кого аккаунт.',
  newUserQ:'Как вы будете пользоваться FlyerMap?', newUserWorker:'Я раздаю флаеры', newUserWorkerSub:'У вас есть код или ссылка от вашей фирмы.',
  newUserFirm:'Я регистрирую свою фирму', newUserFirmSub:'Вы планируете заказы и распределяете раздающих.',
  firmRegTitle:'Регистрация фирмы', firmRegHint:'Эти данные раздающие увидят в политике конфиденциальности: ваша фирма отвечает за их данные.', firmRegBtn:'Зарегистрировать фирму',
  fmName:'Название фирмы с формой', fmNamePh:'например, Muster Prospektverteilung GmbH', fmStreet:'Улица и дом', fmZip:'Индекс', fmCity:'Город',
  fmRep:'Представитель', fmRepPh:'Директор или владелец', fmEmail:'E-mail для вопросов о данных', fmPhone:'Телефон (необязательно)',
  fmDpo:'Уполномоченный по защите данных (необязательно)', fmDpoPh:'Имя и контакт', fmWorksCouncil:'У нас есть совет работников (Betriebsrat)',
  fmAvvAccept:'Я принимаю для фирмы договор об обработке данных (AVV).', fmAvvRead:'Читать AVV', avvTitle:'Договор об обработке данных (AVV)',
  firm:'Фирма', firmMissing:'Заполните данные фирмы — они показываются раздающим в политике конфиденциальности.', firmAvvMissing:'Примите договор об обработке данных (AVV).',
  firmCode:'Код фирмы для раздающих', firmCodeHint:'Новые раздающие вводят этот код при регистрации или открывают ссылку.',
  firmInviteText:'Регистрируйся в FlyerMap для {firm}: {link} – код фирмы: {code}',
  avvAccepted:'AVV принят {d} ({v})', avvNotAccepted:'AVV ещё не принят', firmEdit:'Изменить данные фирмы', firmNewCode:'Новый код',
  firmNewCodeQ:'Старый код и ссылка перестанут работать. Уже зарегистрированные раздающие останутся.',
  joinCode:'Код фирмы', joinCodeHint:'8 символов — его даёт ваша фирма (или откройте её ссылку).', joinCodeOk:'Фирма: {name}', joinCodeBad:'Код не найден',
  myFirm:'Фирма',
  e_company_name_required:'Введите название фирмы.', e_company_street_required:'Введите улицу и дом.', e_company_zip_required:'Введите индекс из 5 цифр.',
  e_company_city_required:'Введите город.', e_company_rep_required:'Укажите представителя фирмы.', e_company_email_required:'Введите правильный e-mail.',
  e_avv_required:'Примите AVV.', e_avv_outdated:'AVV изменился — перезагрузите приложение.', e_code_invalid:'Код фирмы не найден. Спросите у своей фирмы.',
  e_phone_other_company:'Этот номер уже зарегистрирован в другой фирме.', e_already_admin:'Вы уже админ фирмы.',
  offersQ:'Предложения работы от других фирм?', offersYes:'Да, хочу получать предложения', offersNo:'Нет, спасибо', offersQSub:'Другие фирмы в FlyerMap увидят ваше имя, города и телефон и смогут предложить работу — без геопозиции и рабочих дней. Можно отключить в профиле в любой момент.',
  offersOptIn:'Я хочу получать предложения работы и от других фирм (добровольно).', offersOptInSub:'Тогда другие фирмы в FlyerMap увидят ваше имя, города и телефон — без геопозиции и рабочих дней. Можно отключить в профиле в любой момент.',
  poolTitle:'Раздающие других фирм (открыты для предложений)', poolHint:'Эти раздающие согласились получать предложения работы от других фирм.', poolNone:'Пока никого.', poolMsg:'Здравствуйте, мы нашли вас через FlyerMap, у нас есть работа для вас.',
  master:'Платформа — все фирмы', msCompanies:'Фирмы', msWorkers:'Раздающие', msOpen:'Открыты для предложений', msNoName:'(без названия)', msNoAvv:'Нет AVV', msNoData:'Нет данных фирмы', msNone:'Фирм нет',
  msCounts:'{a} админ · {w} раздающих · {o} заказов', msLast:'последняя активность {a}', msSearch:'Имя, телефон или фирма', msOffersOk:'открыт для предложений',
  msMasters:'Мастер-админы', msYou:'вы', msRemove:'Удалить', msRemoveQ:'Этот человек потеряет доступ ко всем фирмам.', msInvited:'приглашён', msAdd:'Добавить мастер-админа',
  msAddHint:'Телефон или e-mail уже существующего аккаунта FlyerMap.', msNoAccount:'С этим номером или e-mail аккаунта ещё нет. Человек должен сначала один раз войти.', msBadIdent:'Введите телефон или e-mail.', msAdded:'Добавлено', msInvitedToast:'Приглашение сохранено — сработает при первом входе',
});
// own distribution area + priority areas with a flyer count (30.10.2026)
Object.assign(T.de, {
  mustTitle:'Pflichtgebiete', mustHint:'Hier soll auf jeden Fall ein Teil der Flyer verteilt werden – du legst fest, wie viele. Sie zählen zur Gesamtzahl, der Rest geht wie gewohnt rund um den Startpunkt.',
  mustNTitle:'Wie viele Flyer in diesem Gebiet?', mustNHint:'Verteilt wird in dem Teil des Gebiets, der dem Startpunkt am nächsten liegt.',
  mustAll:'Alle Briefkästen im Gebiet', mustAllShort:'alle Briefkästen', mustNFly:'{n} Flyer', mustAvail:'≈ {mb} Briefkästen im Gebiet', mustFewer:'weniger als gewünscht',
  change:'Ändern',
  zoneBig:'Im eingezeichneten Gebiet sind ≈ {mb} Briefkästen, geplant sind nur {f} Flyer.', zoneAll:'Alle {f} verteilen', panelHide:'Einklappen', panelShow:'Ausklappen',
  zoneTitle:'Verteilgebiet', zoneAuto:'automatisch', zoneOwn:'selbst eingezeichnet',
  zoneHint:'Automatisch: ein kompaktes Gebiet rund um den Startpunkt. Gefällt es dir nicht, zeichne das Gebiet selbst ein – dann wird nur darin verteilt.',
  zoneHintOwn:'Es wird nur innerhalb des eingezeichneten Gebiets verteilt (und in den Pflichtgebieten).',
  zoneDraw:'Gebiet selbst einzeichnen', zoneRedraw:'Gebiet bearbeiten', zoneBackAuto:'Wieder automatisch',
  zoneDrawHint:'Tippe Punkte um dein Verteilgebiet – Punkte lassen sich verschieben',
  zoneSmall:'Im eingezeichneten Gebiet sind nur ≈ {mb} Briefkästen, aber {f} Flyer. Größer zeichnen oder weniger Flyer:',
});
Object.assign(T.ru, {
  mustTitle:'Обязательные участки', mustHint:'Здесь нужно раздать часть флаеров — вы сами задаёте сколько. Они входят в общее число, остальное — как обычно вокруг точки старта.',
  mustNTitle:'Сколько флаеров в этом участке?', mustNHint:'Раздаётся в той части участка, что ближе всего к точке старта.',
  mustAll:'Все ящики в участке', mustAllShort:'все ящики', mustNFly:'{n} флаеров', mustAvail:'≈ {mb} ящиков в участке', mustFewer:'меньше, чем нужно',
  change:'Изменить',
  zoneBig:'В нарисованном районе ≈ {mb} ящиков, а запланировано только {f} флаеров.', zoneAll:'Раздать все {f}', panelHide:'Свернуть', panelShow:'Развернуть',
  zoneTitle:'Район раздачи', zoneAuto:'автоматически', zoneOwn:'нарисован вручную',
  zoneHint:'Автоматически: компактный район вокруг точки старта. Если не нравится — нарисуйте район сами, тогда раздача будет только в нём.',
  zoneHintOwn:'Раздача только внутри нарисованного района (и в обязательных участках).',
  zoneDraw:'Нарисовать район самому', zoneRedraw:'Изменить район', zoneBackAuto:'Снова автоматически',
  zoneDrawHint:'Ставьте точки вокруг района — их можно двигать',
  zoneSmall:'В нарисованном районе только ≈ {mb} ящиков, а флаеров {f}. Нарисуйте больше или уменьшите флаеры:',
});
// open routes: distributors take free routes of their company themselves (31.10.2026)
Object.assign(T.de, {
  openRoutes:'Freie Routen', openHint:'Hier ist noch niemand eingeteilt – du kannst eine Route selbst übernehmen.', stOpen:'Frei',
  openDetailHint:'Diese Route hat noch niemand. Wähle deine Tage und übernimm sie – der Disponent sieht es sofort.',
  openRoute:'Freie Route', claim:'Route übernehmen', claimed:'Route übernommen',
  e_plan_taken:'Diese Route hat gerade jemand anderes übernommen.', e_already_in_task:'Du hast in diesem Auftrag schon eine Route.',
});
Object.assign(T.ru, {
  openRoutes:'Свободные маршруты', openHint:'Сюда ещё никто не назначен — можно взять маршрут самому.', stOpen:'Свободен',
  openDetailHint:'Этот маршрут ещё никто не взял. Выберите свои дни и возьмите его — диспетчер сразу это увидит.',
  openRoute:'Свободный маршрут', claim:'Взять маршрут', claimed:'Маршрут ваш',
  e_plan_taken:'Этот маршрут только что взял кто-то другой.', e_already_in_task:'В этом заказе у вас уже есть маршрут.',
});
Object.assign(T.de, { assignHint:'Wähle für jede Route einen Mitarbeiter. Routen ohne Mitarbeiter sehen alle Verteiler deiner Firma als „Freie Route“ und können sie selbst übernehmen.' });
Object.assign(T.ru, { assignHint:'Выберите работника для каждого маршрута. Маршруты без работника все раздающие вашей фирмы видят как «Свободный маршрут» и могут взять их сами.' });
// big map for distributors (01.11.2026)
Object.assign(T.de, { area:'Gebiet', routeLen:'Strecke', mapBig:'Große Karte', mapSmall:'Details' });
Object.assign(T.ru, { area:'Район', routeLen:'Длина', mapBig:'Большая карта', mapSmall:'Подробно' });
// guidance to the route when the walker is away from it (01.11.2026)
Object.assign(T.de, { navToStart:'Zum Routenbeginn · {d}', navBack:'Zurück zur Route · {d}', navToSub:'Der lila Linie folgen · Kartentaste rechts = Fußweg' });
Object.assign(T.ru, { navToStart:'К началу маршрута · {d}', navBack:'Назад к маршруту · {d}', navToSub:'Идите по фиолетовой линии · кнопка карты справа = пешеходный путь' });
Object.assign(T.de, { rvLive:'Wo gerade' });
Object.assign(T.ru, { rvLive:'Где сейчас' });
Object.assign(T.de, { contDayN:'Tag {n} fortsetzen', navLeft:'Noch {n} % offen · nächste Straße {d}' });
Object.assign(T.ru, { contDayN:'Продолжить день {n}', navLeft:'Ещё не пройдено {n} % · ближайшая улица {d}' });
Object.assign(T.de, { rerouted:'Route an deinen Weg angepasst' });
Object.assign(T.ru, { rerouted:'Маршрут подстроен под ваш путь' });
Object.assign(T.de, { checkpoints:'Checkpoints', cpTitle:'Tag {d} · Abschnitt {n} · {p} % erledigt' });
Object.assign(T.ru, { checkpoints:'Чекпоинты', cpTitle:'День {d} · участок {n} · пройдено {p} %' });
Object.assign(T.de, { walkedLine:'Gelaufen: {km} · {h} Std. Arbeitszeit', walkedLive:'läuft gerade' });
Object.assign(T.ru, { walkedLine:'Пройдено: {km} · {h} ч работы', walkedLive:'сейчас в пути' });
Object.assign(T.de, { rvDoneBefore:'Schon erledigt' });
Object.assign(T.ru, { rvDoneBefore:'Уже пройдено' });
Object.assign(T.de, { skipBtn:'Nicht nötig', skipQ:'Diesen Abschnitt überspringen?', skipText:'Der rot markierte Abschnitt (≈ {d}) wird als „nicht nötig“ markiert, z. B. Straße ohne Häuser oder Häuser schon von einer anderen Straße aus beliefert. Der Admin sieht das.', skipYes:'Überspringen', skipDone:'Übersprungen – Route angepasst', skipNone:'Vor dir ist kein offener Abschnitt', rvSkipped:'Übersprungen' });
Object.assign(T.ru, { skipBtn:'Не нужно', skipQ:'Пропустить этот участок?', skipText:'Участок, отмеченный красным (≈ {d}), будет помечен как «не нужно»: например, дорога без домов или дома уже обойдены с другой улицы. Админ это увидит.', skipYes:'Пропустить', skipDone:'Пропущено — маршрут обновлён', skipNone:'Впереди нет непройденного участка', rvSkipped:'Пропущено' });
Object.assign(T.de, { navTarget:'Nächstes Ziel' });
Object.assign(T.ru, { navTarget:'Следующая цель' });
Object.assign(T.de, { dayEndBtn:'Tag {n} beenden · Tag {m} starten', dayEndQ:'Tag {n} beenden?', dayEndText:'Von Tag {n} sind noch ≈ {p} % offen. Diese Reste werden als „nicht nötig“ markiert (der Admin sieht das) und es geht sofort mit Tag {m} weiter.', dayEndYes:'Tag {m} starten', dayEndDone:'Weiter mit Tag {m}' });
Object.assign(T.ru, { dayEndBtn:'Закончить день {n} · начать день {m}', dayEndQ:'Закончить день {n}?', dayEndText:'В дне {n} осталось ≈ {p} % непройденного. Эти остатки будут помечены как «не нужно» (админ это увидит), и сразу начнётся день {m}.', dayEndYes:'Начать день {m}', dayEndDone:'Продолжаем: день {m}' });
Object.assign(T.de, { rvOutside:'davon außerhalb der Routen' });
Object.assign(T.ru, { rvOutside:'из них вне маршрутов' });
Object.assign(T.de, { haveLink:'Ich habe einen Login-Link', haveLinkHint:'Den Link, den du vom Admin bekommen hast (z. B. per WhatsApp), hier einfügen.', haveLinkGo:'Anmelden', haveLinkBad:'Das ist kein gültiger Login-Link.' });
Object.assign(T.ru, { haveLink:'У меня есть ссылка для входа', haveLinkHint:'Вставьте сюда ссылку, которую прислал админ (например, в WhatsApp).', haveLinkGo:'Войти', haveLinkBad:'Это не ссылка для входа.' });
Object.assign(T.de, { handedLbl:'Verteilt' });
Object.assign(T.ru, { handedLbl:'Роздано' });
Object.assign(T.de, { startTooFar2:'Du bist {d} vom Startpunkt entfernt und auch nicht an einer offenen Stelle deiner Route. Starten kannst du am Startpunkt oder direkt an einer noch offenen Straße deiner Route (bis {r}).' });
Object.assign(T.ru, { startTooFar2:'Вы в {d} от точки старта и не рядом с непройденной частью своего маршрута. Начать можно на точке старта или прямо у ещё не пройденной улицы своего маршрута (до {r}).' });
Object.assign(T.de, { hoursLbl:'Arbeitszeit (gemacht / Plan)' });
Object.assign(T.ru, { hoursLbl:'Часы (сделано / по плану)' });
Object.assign(T.de, { whyLbl:'Warum?', whyPh:'Grund kurz beschreiben', whyNeed:'Bitte einen Grund wählen oder schreiben.', why1:'Keine Häuser / nur Straße', why2:'Kein Zugang (privat, Tor, Baustelle)', why3:'Schon verteilt (von anderer Straße)', why4:'Gefährlich (keine Gehwege, Schnellstraße)', why5:'Keine Zeit / keine Flyer mehr' });
Object.assign(T.ru, { whyLbl:'Почему?', whyPh:'Коротко опишите причину', whyNeed:'Выберите или напишите причину.', why1:'Нет домов / только дорога', why2:'Нет доступа (частное, ворота, стройка)', why3:'Уже разнесено (с другой улицы)', why4:'Опасно (нет тротуара, трасса)', why5:'Нет времени / закончились флаеры' });
Object.assign(T.de, { chgDates:'Tage ändern', datesChangedTitle:'Neue Arbeitstage: {title}' });
Object.assign(T.ru, { chgDates:'Изменить дни', datesChangedTitle:'Новые рабочие дни: {title}' });
Object.assign(T.de, { allLinks:'Login-Links aller Mitarbeiter' });
Object.assign(T.ru, { allLinks:'Ссылки для входа всех работников' });
Object.assign(T.de, { pauseLbl:'Pause' });
Object.assign(T.ru, { pauseLbl:'Пауза' });
Object.assign(T.de, { openWorker:'Mitarbeiter-Seite öffnen', swapWorker:'Wechseln' });
Object.assign(T.ru, { openWorker:'Открыть страницу работника', swapWorker:'Заменить' });
Object.assign(T.de, { mainCity:'Hauptstadt', sideTowns:'Weitere Orte (optional)', sideTownsHint:'Wo der Kunde zusätzlich verteilen möchte – Name eingeben, der Ort wird mit seinen Grenzen als Pflichtgebiet übernommen.', townSearch:'Ort / Ortsteil eingeben', placeLoading:'Grenzen werden geladen …', placeTooFar:'Dieser Ort ist mehr als {km} km vom Startpunkt entfernt – dafür besser einen eigenen Auftrag anlegen.', placeCircle:'Keine Grenzen gefunden – Kreis um den Ortskern übernommen. Bei Bedarf selbst zeichnen.' });
Object.assign(T.ru, { mainCity:'Основной город', sideTowns:'Дополнительные места (по желанию)', sideTownsHint:'Где заказчик хочет раздать дополнительно – введите название, место с его границами станет обязательным участком.', townSearch:'Город / район / деревня', placeLoading:'Загружаем границы …', placeTooFar:'Это место дальше {km} км от старта – лучше сделать для него отдельный заказ.', placeCircle:'Границы не найдены – взят круг вокруг центра. При необходимости нарисуйте сами.' });
Object.assign(T.de, { pwChange:'Passwort ändern', pwNew:'Neues Passwort', pwAgain:'Neues Passwort wiederholen', pwShort:'Mindestens 8 Zeichen.', pwDiff:'Die Passwörter sind nicht gleich.' });
Object.assign(T.ru, { pwChange:'Изменить пароль', pwNew:'Новый пароль', pwAgain:'Повторите новый пароль', pwShort:'Минимум 8 символов.', pwDiff:'Пароли не совпадают.' });
Object.assign(T.de, { sideTitle:'Weitere Orte (mit Anfahrt)', sideAdded:'{name} ist weiter weg – eigener Startpunkt, Anfahrt mit Bus/Bahn', sideOwn:'eigene Anfahrt · {km} km · {n} Flyer', sideOwnHint:'Weiter entfernte Orte bleiben im selben Auftrag mit eigenem Startpunkt. Die Tage werden nach Zeit aufgeteilt (z. B. Rest der Hauptstadt und dann der Ort am selben Tag). Für die Anfahrt bekommt der Mitarbeiter Bus-/Bahn-Vorschläge.', loadingSide:'Weitere Orte werden geladen …' });
Object.assign(T.ru, { sideTitle:'Доп. места (с переездом)', sideAdded:'{name} далеко – свой старт, переезд на автобусе/поезде', sideOwn:'с переездом · {km} км · {n} флаеров', sideOwnHint:'Дальние места остаются в том же заказе со своим стартом. Дни делятся по времени (например, остаток основного города и потом это место в тот же день). Для переезда работнику предлагаются автобус/поезд.', loadingSide:'Загружаем доп. места …' });
Object.assign(T.de, { busTrain:'Bus & Bahn (Google Maps)', appleMaps:'Apple Karten', onFoot:'Lieber zu Fuß', farAway:'Noch {d} bis zur Route – mit Bus oder Bahn hinfahren?' });
Object.assign(T.ru, { busTrain:'Автобус и поезд (Google Maps)', appleMaps:'Apple Карты', onFoot:'Лучше пешком', farAway:'До маршрута ещё {d} – доехать на автобусе или поезде?' });
Object.assign(T.de, { newLinkAcc:'Mitarbeiter mit Login-Link anlegen', newLinkHint:'Solange die SMS-Anmeldung noch nicht aktiv ist: Konto anlegen und den Link an den Mitarbeiter schicken. Name, Handynummer und Städte trägt er selbst im Profil ein.', nameOpt:'Name (optional)', cityOpt:'Stadt (optional)', createLink:'Konto anlegen', newWorkerName:'Neuer Mitarbeiter' });
Object.assign(T.ru, { newLinkAcc:'Создать работника со ссылкой', newLinkHint:'Пока вход по SMS не работает: создайте аккаунт и отправьте ссылку работнику. Имя, номер и города он впишет сам в профиле.', nameOpt:'Имя (по желанию)', cityOpt:'Город (по желанию)', createLink:'Создать аккаунт', newWorkerName:'Новый работник' });
Object.assign(T.de, { sideTowns:'Nebenstädte (optional)', sideTownsHint:'Wo der Kunde zusätzlich verteilen möchte: Namen eingeben (die Grenzen werden übernommen) oder selbst auf der Karte zeichnen. Weiter entfernte Orte bekommen einen eigenen Startpunkt und einen Mitarbeiter. Die Route wird erst im nächsten Schritt berechnet.', drawOwn:'Selbst auf der Karte zeichnen', areaN:'Gebiet {n}', sideNeedStart:'Zuerst oben die Startadresse suchen (Hauptstadt).' });
Object.assign(T.ru, { sideTowns:'Доп. города (по желанию)', sideTownsHint:'Где заказчик хочет раздать дополнительно: введите название (границы подтянутся) или нарисуйте сами на карте. Дальние места получают свой старт и одного работника. Маршрут считается только на следующем шаге.', drawOwn:'Нарисовать на карте', areaN:'Участок {n}', sideNeedStart:'Сначала найдите сверху адрес старта (основной город).' });
Object.assign(T.de, { busHint:'Mit Bus/Bahn statt zu Fuß (auf dem Weg dorthin keine Briefkästen): {list}' });
Object.assign(T.ru, { busHint:'На автобусе/поезде, а не пешком (по дороге нет почтовых ящиков): {list}' });
Object.assign(T.de, { joinTitle:'Konto erstellen', joinFirm:'Du wurdest von {name} eingeladen. Gib deinen Namen und deine Handynummer ein – deine Städte trägst du danach im Profil ein.', joinGo:'Konto erstellen', inviteTitle:'Einladungslink für neue Mitarbeiter', inviteHint:'Diesen Link an neue Mitarbeiter schicken (z. B. per WhatsApp). Wer ihn öffnet, erstellt sich selbst ein Konto in deiner Firma – ohne SMS. Neuer Link: unter Einstellungen → Firma den Code erneuern.', inviteMsg:'Hallo! Hier kannst du dir dein Konto für die Flyer-Verteilung erstellen: {link}' });
Object.assign(T.ru, { joinTitle:'Создать аккаунт', joinFirm:'Вас пригласила фирма {name}. Введите имя и номер мобильного – города потом впишете в профиле.', joinGo:'Создать аккаунт', inviteTitle:'Ссылка-приглашение для новых работников', inviteHint:'Отправьте эту ссылку новым работникам (например, в WhatsApp). Кто её откроет, сам создаст себе аккаунт в вашей фирме – без SMS. Новая ссылка: Настройки → Фирма → обновить код.', inviteMsg:'Привет! Здесь можно создать аккаунт для раздачи флаеров: {link}' });
Object.assign(T.de, { noPhoneYet:'Handynummer noch nicht eingetragen' });
Object.assign(T.ru, { noPhoneYet:'Номер телефона ещё не указан' });
Object.assign(T.de, { addrMain:'Startadresse in der Hauptstadt', mainCityAuto:'wird aus der Adresse übernommen', startOnMap:'Startpunkt auf der Karte gesetzt.' });
Object.assign(T.ru, { addrMain:'Адрес старта в основном городе', mainCityAuto:'берётся из адреса', startOnMap:'Точка старта выбрана на карте.' });
Object.assign(T.de, { quotaHours:'Danach werden die Stunden berechnet: Strecke ÷ Quote × 30 Min. plus 2 Sek. pro Briefkasten.' });
Object.assign(T.ru, { quotaHours:'По ней считаются часы: длина маршрута ÷ квота × 30 мин. плюс 2 сек. на каждый ящик.' });
Object.assign(T.de, { sideTownsShort:'Nebenstädte' });
Object.assign(T.ru, { sideTownsShort:'Доп. города' });
Object.assign(T.de, { areaWhole:'ganze Gemeinde, ≈ {km2} km²', areaPart:'nur Ortsteil, ≈ {km2} km²' });
Object.assign(T.ru, { areaWhole:'вся община, ≈ {km2} км²', areaPart:'только район, ≈ {km2} км²' });
Object.assign(T.de, { bikeOk:'Zwischen den Orten fahren (Rad, Auto oder Bus)', bikeHint:'Z. B. Dörfer, die 1–3 km auseinander liegen: die Wege zwischen den Orten werden gefahren (≈ 15 km/h + 5 Min.) statt mit 30 Min. Bus gerechnet; womit, ist egal. Verteilt wird zu Fuß.', bikeLbl:'Fahren zwischen Orten', yes:'ja', byBike:'Mit dem Fahrrad (Google Maps)', farBike:'Noch {d} bis zur Route – mit dem Fahrrad hinfahren?' });
Object.assign(T.ru, { bikeOk:'Переезды между местами (велосипед, машина или автобус)', bikeHint:'Например, деревни в 1–3 км друг от друга: переезд считается как поездка (≈ 15 км/ч + 5 мин) вместо 30 мин автобуса; на чём – неважно. Раздают пешком.', bikeLbl:'Переезды между местами', yes:'да', byBike:'На велосипеде (Google Maps)', farBike:'До маршрута ещё {d} – доехать на велосипеде?' });
Object.assign(T.de, { sideFailed:'In diesen Orten wurden innerhalb der Grenze keine Straßen mit Briefkästen gefunden, sie sind nicht in der Route: {list}. Bitte den Ort entfernen und selbst auf der Karte einzeichnen.' });
Object.assign(T.ru, { sideFailed:'В этих местах внутри границы не найдено улиц с ящиками, они не вошли в маршрут: {list}. Удалите место и нарисуйте его на карте сами.' });
Object.assign(T.de, { draftQ:'Entwurf fortsetzen?', draftText:'Es gibt einen nicht gespeicherten Auftrag „{name}“. Weitermachen, wo du aufgehört hast?', draftYes:'Fortsetzen' });
Object.assign(T.ru, { draftQ:'Продолжить черновик?', draftText:'Есть несохранённый заказ «{name}». Продолжить с того места?', draftYes:'Продолжить' });
Object.assign(T.de, { tripsCar:'Autofahrten', tripsBike:'Radwege', tripsBus:'Bus/Bahn-Fahrten' });
Object.assign(T.ru, { tripsCar:'Переезды на машине', tripsBike:'Велопереезды', tripsBus:'Переезды на автобусе' });
Object.assign(T.de, { travelLbl:'Zwischen den Orten', travel_bus:'Bus / Bahn (30 Min. pro Fahrt)', travel_bike:'Fahrrad (≈ 15 km/h)', travel_car:'Auto (≈ 40 km/h)', travelHint:'So werden die Fahrten zwischen Hauptstadt und Nebenstädten gerechnet (echte Straßenlänge, + 5 Min. pro Fahrt). Verteilt wird zu Fuß.', byCar:'Mit dem Auto (Google Maps)' });
Object.assign(T.ru, { travelLbl:'Между местами', travel_bus:'Автобус / поезд (30 мин на поездку)', travel_bike:'Велосипед (≈ 15 км/ч)', travel_car:'Машина (≈ 40 км/ч)', travelHint:'Так считаются переезды между основным городом и доп. городами (реальная длина дорог, + 5 мин на поездку). Раздают пешком.', byCar:'На машине (Google Maps)' });
Object.assign(T.de, { mustTooMany:'Die Nebenstädte mit „alle Briefkästen“ haben zusammen ≈ {mb} Briefkästen, aber es gibt nur {f} Flyer. In Schritt 1 auf den Namen tippen und eine Flyerzahl eintragen – oder mehr Flyer eingeben.' });
Object.assign(T.ru, { mustTooMany:'В доп. городах с «все ящики» вместе ≈ {mb} ящиков, а флаеров всего {f}. В шаге 1 нажмите на название и впишите число флаеров – или увеличьте число флаеров.' });
Object.assign(T.de, { sideOwnKm:'mit Anfahrt · {km} km', splitHint:'Die Flyer werden gleichmäßig auf die Orte verteilt (wo weniger Briefkästen sind, bekommen die anderen mehr): {list}' });
Object.assign(T.ru, { sideOwnKm:'с переездом · {km} км', splitHint:'Флаеры поровну разделены по местам (где ящиков меньше, остаток получают другие): {list}' });
Object.assign(T.de, { tabSettings:'Einstellungen' });
Object.assign(T.ru, { tabSettings:'Настройки' });
Object.assign(T.de, { takenT:'Schicht auf anderem Handy', takenQ:'Deine Schicht läuft jetzt auf einem anderen Handy weiter. Hier wurde sie beendet, nichts wird doppelt gezählt.', otherPhoneT:'Schicht läuft schon', otherPhoneQ:'Mit deinem Konto läuft seit {t} eine Schicht auf einem anderen Handy. Hier starten? Dort wird sie dann beendet.', otherPhoneYes:'Hier starten', autoPaused:'Automatisch pausiert: keine Bewegung seit {t}. Tippe auf „Weiter“, wenn du weitermachst.' });
Object.assign(T.ru, { takenT:'Смена на другом телефоне', takenQ:'Твоя смена продолжается на другом телефоне. Здесь она завершена, ничего не считается дважды.', otherPhoneT:'Смена уже идёт', otherPhoneQ:'С твоего аккаунта с {t} идёт смена на другом телефоне. Начать здесь? Там она завершится.', otherPhoneYes:'Начать здесь', autoPaused:'Автопауза: нет движения с {t}. Нажми «Продолжить», когда продолжишь.' });
Object.assign(T.de, { progLbl:'Fortschritt' });
Object.assign(T.ru, { progLbl:'Выполнено' });
Object.assign(T.de, { invSection:'Neue Mitarbeiter einladen & Login-Links' });
Object.assign(T.ru, { invSection:'Пригласить работников и логин-ссылки' });
Object.assign(T.de, { waLogin:'Mit WhatsApp anmelden', waConfirm:'Nummer per WhatsApp bestätigen', waTitle:'Per WhatsApp bestätigen', waHint:'Tippe auf „WhatsApp öffnen“ und schicke die fertige Nachricht ab. Danach geht es hier von selbst weiter.', waOpen:'WhatsApp öffnen', waWait:'Warte auf deine Nachricht …', waTimeout:'Zeit abgelaufen. Bitte noch einmal versuchen.', waOff:'WhatsApp-Bestätigung ist noch nicht eingerichtet.', waPhoneOk:'Nummer bestätigt: {p}', e_wa_expired:'Code abgelaufen. Bitte noch einmal versuchen.' });
Object.assign(T.ru, { waLogin:'Войти через WhatsApp', waConfirm:'Подтвердить номер через WhatsApp', waTitle:'Подтверждение через WhatsApp', waHint:'Нажми «Открыть WhatsApp» и отправь готовое сообщение. После этого всё продолжится здесь само.', waOpen:'Открыть WhatsApp', waWait:'Ждём твоё сообщение …', waTimeout:'Время вышло. Попробуй ещё раз.', waOff:'Подтверждение через WhatsApp ещё не настроено.', waPhoneOk:'Номер подтверждён: {p}', e_wa_expired:'Код устарел. Попробуй ещё раз.' });
Object.assign(T.de, { prevWorker:'Vorher: {n} · {km} · {h} h' });
Object.assign(T.ru, { prevWorker:'Раньше: {n} · {km} · {h} ч' });
Object.assign(T.de, { oneDayHint:'Alles zusammen ≈ {h} Std. – das schafft 1 Mitarbeiter an 1 Tag.', fitsOne:'Passt in 1 Tag.' });
Object.assign(T.ru, { oneDayHint:'Всего ≈ {h} ч – это сделает 1 работник за 1 день.', fitsOne:'Укладывается в 1 день.' });
Object.assign(T.de, { startAnywhere:'Darf überall starten (ohne Startpunkt-Prüfung)' });
Object.assign(T.ru, { startAnywhere:'Может начинать где угодно (без проверки точки старта)' });
Object.assign(T.de, { mergeHint:'{n} hat {k} Routen in diesem Auftrag.', mergeBtn:'Zu einer Route zusammenlegen', mergeQ:'Die {k} Routen von {n} werden eine Route: die Tage folgen nacheinander, Erledigtes und alle Schichten bleiben. {n} wählt danach die Tage neu.' });
Object.assign(T.ru, { mergeHint:'У {n} {k} маршрута в этом заказе.', mergeBtn:'Объединить в один маршрут', mergeQ:'{k} маршрута {n} станут одним: дни идут друг за другом, сделанное и все смены сохраняются. Потом {n} заново выбирает дни.' });
Object.assign(T.de, { cpRemove:'Entfernen (hier nicht verteilen)', cpRestore:'Wieder aufnehmen', cpRemovedInfo:'Entfernt – zählt nicht zum Auftrag', cpWord:'Checkpoint', cpPct:'{p} % erledigt', cpClose:'Als erledigt schließen', cpReopen:'Wieder öffnen', restLbl:'Noch offen', hShort:'Std.', dayDone:'erledigt', restLine:'Noch offen: ≈ {km} · {h} Std.', restNone:'Alles erledigt' });
Object.assign(T.ru, { cpRemove:'Удалить (здесь не раздавать)', cpRestore:'Вернуть в маршрут', cpRemovedInfo:'Удалён – не входит в заказ', cpWord:'Чекпоинт', cpPct:'пройдено {p} %', cpClose:'Закрыть как пройденный', cpReopen:'Открыть снова', restLbl:'Осталось', hShort:'ч', dayDone:'сделано', restLine:'Осталось: ≈ {km} · {h} ч', restNone:'Всё сделано' });
Object.assign(T.de, { redayBtn:'Rest neu auf Tage verteilen', redayHint:'Die Route bleibt gleich, Erledigtes bleibt erledigt und wird übersprungen. Die offene Arbeit wird gleichmäßig auf die Tage verteilt; der Mitarbeiter wählt die Tage neu.', redayN:'Anzahl Tage', openH:'offen ≈ {h} Std.' });
Object.assign(T.ru, { redayBtn:'Распределить остаток по дням', redayHint:'Маршрут тот же, сделанное остаётся сделанным и пропускается. Оставшаяся работа делится поровну на дни; работник заново выбирает дни.', redayN:'Сколько дней', openH:'осталось ≈ {h} ч' });
Object.assign(T.de, { stCancelled:'Storniert', cancelTask:'Stornieren', cancelTaskQ:'Auftrag stornieren? Er verschwindet bei den Mitarbeitern, Gelaufenes bleibt gespeichert. „Wieder öffnen“ macht es rückgängig.' });
Object.assign(T.ru, { stCancelled:'Отменён', cancelTask:'Отменить заказ', cancelTaskQ:'Отменить заказ? Он пропадёт у работников, пройденное останется сохранённым. «Открыть снова» вернёт его.' });
Object.assign(T.de, { replanWork:'Routen neu planen (läuft schon)', replanWorkHint:'Gelaufenes bleibt gespeichert und zählt auf den neuen Routen als erledigt. Die Mitarbeiter werden benachrichtigt.', replanLive:'Gerade ist jemand in diesem Auftrag unterwegs. Neu planen geht nach dem Feierabend.', routeChangedTitle:'Route geändert: {title}', routeChangedBody:'Der Auftrag wurde neu geplant. {date}≈ {mb} Briefkästen · {km}. Bitte Seite aktualisieren.', routeChangedDays:'Der Auftrag wurde neu geplant und braucht jetzt mehr Tage. Bitte die Route ansehen und die Tage neu wählen.' });
Object.assign(T.ru, { replanWork:'Пересчитать маршруты (заказ уже идёт)', replanWorkHint:'Пройденное сохраняется и на новых маршрутах считается сделанным. Работники получат уведомление.', replanLive:'Сейчас кто-то идёт по этому заказу. Пересчитать можно после Feierabend.', routeChangedTitle:'Маршрут изменён: {title}', routeChangedBody:'Заказ пересчитан. {date}≈ {mb} ящиков · {km}. Обновите страницу.', routeChangedDays:'Заказ пересчитан, и теперь нужно больше дней. Посмотрите маршрут и выберите дни заново.' });
Object.assign(T.de, { noQuota:'Ohne Quote (keine Tempo-Warnungen, z. B. mit Auto)', driveTip:'Fahrt · {km} (zählt als Arbeitszeit, nicht als verteilt)' });
Object.assign(T.ru, { noQuota:'Без квоты (без предупреждений о темпе, напр. с машиной)', driveTip:'Поездка · {km} (рабочее время, но не раздача)' });
Object.assign(T.de, { tabStats:'Statistik' });
Object.assign(T.ru, { tabStats:'Статистика' });
Object.assign(T.de, { fRange:'Zeitraum', fWho:'Mitarbeiter suchen' });
Object.assign(T.ru, { fRange:'Период', fWho:'Поиск работника' });
Object.assign(T.de, { joinPhone:'Handynummer', joinPhoneHint:'Damit du dich später auf jedem Handy wieder in dasselbe Konto einloggst.', joinPhoneNeed:'Bitte deine Handynummer eingeben.', joinPhoneTaken:'Mit dieser Nummer gibt es schon ein Konto.', joinToLogin:'Anmelden' });
Object.assign(T.ru, { joinPhone:'Номер мобильного', joinPhoneHint:'Чтобы потом на любом телефоне входить в этот же аккаунт.', joinPhoneNeed:'Введите номер мобильного.', joinPhoneTaken:'С этим номером аккаунт уже есть.', joinToLogin:'Войти' });
Object.assign(T.de, { more:'Mehr' }); Object.assign(T.ru, { more:'Ещё' });
Object.assign(T.de, { nobodyLiveHint:'Gerade ist niemand unterwegs.', chipsAll:'Alle {n} anzeigen', chipsLess:'Nur Unterwegs' });
Object.assign(T.ru, { nobodyLiveHint:'Сейчас никто не в пути.', chipsAll:'Показать всех ({n})', chipsLess:'Только в пути' });
Object.assign(T.de, { waLoginHint:'WhatsApp öffnet sich mit einer fertigen Nachricht – einfach absenden. So bestätigst du deine Nummer, ohne SMS.', noWaYet:'Die Anmeldung per WhatsApp wird gerade eingerichtet. Bis dahin meldest du dich mit dem Login-Link von deinem Admin an.' });
Object.assign(T.ru, { waLoginHint:'Откроется WhatsApp с готовым сообщением — просто отправьте его. Так номер подтверждается без SMS.', noWaYet:'Вход через WhatsApp сейчас настраивается. До этого входите по Login-Link от вашего админа.' });
Object.assign(T.de, { mergeTasks:'Aufträge zusammenführen', mergeHint:'Routen, Arbeitstage, GPS-Spuren und Mitarbeiter der gewählten Aufträge kommen in „{title}“. Die Flyer werden addiert. Lässt sich rückgängig machen.', mergeGo:'Zusammenführen', mergeNone:'Bitte mindestens einen Auftrag wählen.', mergeQ:'{n} Auftrag/Aufträge in „{title}“ zusammenführen?', mergeDone:'{n} Auftrag/Aufträge zusammengeführt' });
Object.assign(T.ru, { mergeTasks:'Объединить заказы', mergeHint:'Маршруты, рабочие дни, GPS-треки и работники выбранных заказов перейдут в «{title}». Флаеры суммируются. Можно отменить.', mergeGo:'Объединить', mergeNone:'Выберите хотя бы один заказ.', mergeQ:'Объединить {n} заказ(а) в «{title}»?', mergeDone:'Объединено заказов: {n}' });
Object.assign(T.de, { adjust:'anpassen', flDoneManual:'Angabe vom {d}', stillWorking:'Arbeit läuft weiter', flDoneHint:'Wie viele Flyer sind wirklich verteilt (z. B. nach gezählten Paketen)? Leer lassen = Schätzung aus den GPS-Spuren.', flDoneAuto:'automatisch (GPS)', flDoneBad:'Bitte eine Zahl eingeben.' });
Object.assign(T.ru, { adjust:'изменить', flDoneManual:'данные от {d}', stillWorking:'работа идёт дальше', flDoneHint:'Сколько флаеров реально роздано (например, по пересчитанным пачкам)? Пусто = оценка по GPS-трекам.', flDoneAuto:'автоматически (GPS)', flDoneBad:'Введите число.' });

Object.assign(T.de, { shapeEdit:'Form bearbeiten' });
Object.assign(T.ru, { shapeEdit:'Изменить форму' });

Object.assign(T.de, { routeFlyers:'≈ {n} Flyer' });
Object.assign(T.ru, { routeFlyers:'≈ {n} флаеров' });

Object.assign(T.de, { rideTip:'≈ {min} Min. Fahrt · {km} km', rideTipBus:'Bus / Bahn ≈ {min} Min. · {km} km' });
Object.assign(T.ru, { rideTip:'≈ {min} мин в пути · {km} км', rideTipBus:'Автобус / поезд ≈ {min} мин · {km} км' });

Object.assign(T.de, { shareOfMb:'{n} von {mb} Briefk.', allMbBtn:'Alle {n} nehmen', allMbOn:'alle Briefkästen', allMbHint:'Jeder Briefkasten in diesem Ort bekommt einen Flyer; die übrigen Flyer teilen sich die anderen Orte', allMbOffHint:'Wieder gleichmäßig aufteilen', allMbTooMany:'Die Orte mit „alle Briefkästen“ haben ≈ {mb} Briefkästen, aber der Auftrag hat nur {f} Flyer.', allMbRaise:'Flyer auf {f} erhöhen' });
Object.assign(T.ru, { shareOfMb:'{n} из {mb} ящ.', allMbBtn:'Взять все {n}', allMbOn:'все ящики', allMbHint:'Флаер в каждый ящик этого места; остальные флаеры делятся между другими местами', allMbOffHint:'Снова делить поровну', allMbTooMany:'В местах «все ящики» ≈ {mb} ящиков, а в заказе только {f} флаеров.', allMbRaise:'Увеличить флаеры до {f}' });
Object.assign(T.de, { allMbPlain:'Alle Briefkästen', mainAllBtn:'Alle Briefkästen der Stadt', mainAllOn:'ganze Stadt · ≈ {mb} Briefkästen', mainAllHint:'Die Stadtgrenze wird das Verteilgebiet; jeder Briefkasten darin bekommt einen Flyer', mainAllNote:'Ganze Stadt {city}: alle ≈ {mb} Briefkästen werden verteilt.', ecoNote:'Effizient geplant: ≈ {used} statt {asked} Flyer – die übrigen Straßen liegen weit draußen und haben wenige Briefkästen.', exactBtn:'Genau {f} verteilen', exactOn:'Es werden genau {f} Flyer verteilt.', ecoBtn:'Effizienter planen' });
Object.assign(T.ru, { allMbPlain:'Все ящики', mainAllBtn:'Все ящики города', mainAllOn:'весь город · ≈ {mb} ящиков', mainAllHint:'Граница города станет районом раздачи; флаер в каждый ящик внутри', mainAllNote:'Весь город {city}: раздаются все ≈ {mb} ящиков.', ecoNote:'Экономный план: ≈ {used} вместо {asked} флаеров — остальные улицы далеко и там мало ящиков.', exactBtn:'Раздать ровно {f}', exactOn:'Раздаётся ровно {f} флаеров.', ecoBtn:'Спланировать экономнее' });
Object.assign(T.de, { coresLbl:'Nur dichte Ortskerne', coresHint:'Verteilt wird nur, wo viele Briefkästen nah beieinander liegen. Weiler, Einzelhäuser und Fußwege von Dorf zu Dorf fallen weg – von Kern zu Kern fährt man mit dem Auto.', togetherLbl:'Alle fahren zusammen in einem Auto', togetherHint:'Jeder Ortskern wird unter allen aufgeteilt, alle fahren dieselbe Reihenfolge und hören am selben Ort auf.', coresSum:'{n} Ortskerne · ≈ {mb} Briefkästen' });
Object.assign(T.ru, { coresLbl:'Только плотные центры деревень', coresHint:'Раздаём только там, где много ящиков рядом. Хутора, отдельные дома и пешие переходы из деревни в деревню выпадают — между центрами едут на машине.', togetherLbl:'Все едут вместе в одной машине', togetherHint:'Каждый центр делится между всеми, все едут в одном порядке и заканчивают день в одном месте.', coresSum:'{n} центров · ≈ {mb} ящиков' });
Object.assign(T.de, { coresSmall:'Die dichten Ortskerne haben zusammen nur ≈ {mb} Briefkästen. Für mehr Flyer weitere Orte hinzufügen.' });
Object.assign(T.ru, { coresSmall:'В плотных центрах всего ≈ {mb} ящиков. Для большего числа флаеров добавьте ещё места.' });
Object.assign(T.de, { firstBtn:'Hier beginnen', firstOn:'Tour beginnt hier', firstHint:'Die Tour startet in diesem Ort, danach geht es auf dem kürzesten Weg weiter' });
Object.assign(T.ru, { firstBtn:'Начать здесь', firstOn:'Маршрут начинается здесь', firstHint:'Маршрут начинается в этом месте, дальше — кратчайшим путём' });
Object.assign(T.de, { byColorTitle:'Nach Farbe einteilen', byColorHint:'Eine Person bekommt alle Routen dieser Farbe – in allen zusammengeführten Aufträgen.', byColorN:'{n} Routen', byColorMixed:'— verschieden —' });
Object.assign(T.ru, { byColorTitle:'Назначить по цвету', byColorHint:'Один человек получает все маршруты этого цвета — во всех объединённых заказах.', byColorN:'{n} маршр.', byColorMixed:'— разные —' });
Object.assign(T.de, { zonesTitle:'Alle Zonen', zonesN:'{n} Zonen', zonesHint:'Der ganze Plan auf einer Karte. Du entscheidest selbst, wo du anfängst: Reihenfolge mit ↑ ↓ ändern und auf eine Zone tippen, um sie anzusehen und zu starten.', zonesMine:'Deine Zonen', zonesOther:'Kollegen', zonesAll:'Alle Zonen annehmen', zonesFrom:'Erster Tag', zonesAllHint:'Die Tage werden in deiner Reihenfolge verteilt (≈ {h} Std. pro Tag). Einzelne Tage kannst du danach in jeder Zone ändern.', zonesAccepted:'{n} Zonen angenommen', zonesBig:'Ganzer Plan groß', zonesNext:'Weiter mit: {p}', zoneUp:'Nach oben', zoneDown:'Nach unten', zoneOf:'Zone {n} von {k}' });
Object.assign(T.ru, { zonesTitle:'Все зоны', zonesN:'{n} зон', zonesHint:'Весь план на одной карте. Сами решайте, с чего начать: меняйте порядок ↑ ↓ и нажмите на зону, чтобы посмотреть и начать.', zonesMine:'Твои зоны', zonesOther:'Коллеги', zonesAll:'Принять все зоны', zonesFrom:'Первый день', zonesAllHint:'Дни распределяются в твоём порядке (≈ {h} ч в день). Потом в каждой зоне можно поменять день.', zonesAccepted:'Принято зон: {n}', zonesBig:'Весь план крупно', zonesNext:'Дальше: {p}', zoneUp:'Выше', zoneDown:'Ниже', zoneOf:'Зона {n} из {k}' });
Object.assign(T.de, { autoPaused:'Automatisch pausiert: keine Bewegung seit {t}. Sobald du weiterläufst, geht die Arbeitszeit von selbst weiter.', autoResumed:'Du läufst wieder – die Arbeitszeit läuft weiter.' });
Object.assign(T.ru, { autoPaused:'Автопауза: нет движения с {t}. Как только пойдёшь дальше, рабочее время продолжится само.', autoResumed:'Ты снова идёшь — рабочее время продолжается.' });
Object.assign(T.de, { autoPauseHint:'Automatische Pause (10 Min. keine Bewegung). Lauf einfach weiter – die Arbeitszeit geht von selbst weiter.' });
Object.assign(T.ru, { autoPauseHint:'Автопауза (10 мин без движения). Просто иди дальше — рабочее время продолжится само.' });
Object.assign(T.de, { stillT:'Pause in 2 Minuten', stillQ:'Du bewegst dich seit 8 Minuten nicht. In {m} Minuten beginnt automatisch die Pause (unbezahlt, ab dem Moment, als du stehen geblieben bist). Sobald du weiterläufst, geht die Arbeitszeit weiter.', stillWork:'Ich arbeite noch', togetherT:'Ihr lauft zusammen', togetherQ:'Du läufst gerade direkt neben {n}. Wenn ihr länger als 5 Minuten zusammen lauft, zählt die Arbeitszeit nur bei der Person, deren Route ihr lauft – bei der anderen nicht. Jeder läuft seine eigene Route.' });
Object.assign(T.ru, { stillT:'Пауза через 2 минуты', stillQ:'Ты не двигаешься уже 8 минут. Через {m} мин. автоматически начнётся пауза (неоплачиваемая, с момента, когда ты остановился). Как только пойдёшь дальше, рабочее время продолжится.', stillWork:'Я ещё работаю', togetherT:'Вы идёте вместе', togetherQ:'Ты сейчас идёшь рядом с {n}. Если вы идёте вместе дольше 5 минут, рабочее время засчитывается только тому, чей маршрут вы проходите, второму нет. Каждый идёт свой маршрут.' });
Object.assign(T.de, { togetherBadge:'−{m} Min. zusammen', togetherNote:'Zusammen mit {n} gelaufen ({t}, {m} Min.) – auf deren Route, darum hier nicht als Arbeitszeit gezählt.', togetherNoteUndone:'Zusammen mit {n} gelaufen ({t}, {m} Min.) – vom Admin trotzdem als Arbeitszeit gezählt.', togetherUndo:'Doch als Arbeitszeit zählen', togetherRedo:'Wieder abziehen' });
Object.assign(T.ru, { togetherBadge:'−{m} мин вместе', togetherNote:'Шли вместе с {n} ({t}, {m} мин) — по их маршруту, поэтому здесь не засчитано как рабочее время.', togetherNoteUndone:'Шли вместе с {n} ({t}, {m} мин) — админ всё равно засчитал как рабочее время.', togetherUndo:'Всё же засчитать', togetherRedo:'Снова вычесть' });
Object.assign(T.de, { lg_today:'Blau: heute noch zu laufen', lg_done:'Grün: erledigt', lg_missed:'Orange: ausgelassen – bitte nachholen', lg_later:'Grau: andere Tage', lg_cp:'Nummern: Checkpoints in Reihenfolge (groß = der nächste, ✓ = fertig). Antippen zeigt die Strecke.', lgTitle:'Was bedeuten die Farben?', lgLeft:'Noch offen: {d}', lgMissed:'davon ausgelassen: {d}', cpName:'Checkpoint {n} von {k}', cpInfo:'{p} % erledigt · Strecke {d}', cpInfoDone:'Fertig ✓ · Strecke {d}', cpIsNext:'Das ist dein nächster Checkpoint.', navFinish:'Straße zu Ende laufen · noch {d}', navFinishSub:'Erst bis zum Ende, dann geht es weiter' });
Object.assign(T.ru, { lg_today:'Синий: сегодня ещё пройти', lg_done:'Зелёный: пройдено', lg_missed:'Оранжевый: пропущено — нужно дойти', lg_later:'Серый: другие дни', lg_cp:'Цифры: чекпоинты по порядку (большой = следующий, ✓ = готов). Нажми — покажет его маршрут.', lgTitle:'Что значат цвета?', lgLeft:'Осталось: {d}', lgMissed:'из них пропущено: {d}', cpName:'Чекпоинт {n} из {k}', cpInfo:'{p} % пройдено · маршрут {d}', cpInfoDone:'Готов ✓ · маршрут {d}', cpIsNext:'Это твой следующий чекпоинт.', navFinish:'Дойди улицу до конца · ещё {d}', navFinishSub:'Сначала до конца, потом дальше' });
Object.assign(T.de, { needHelp:'Brauchst du Hilfe?', helpFaq:'Häufige Fragen', helpProblem:'Problem mit der Route', helpProblemSub:'Der Admin sieht deine Meldung und prüft sie. Die Antwort kommt hier und in deine Nachrichten.', helpWhich:'Welche Route?', helpNoRoute:'Keine bestimmte Route', helpReason:'Was ist das Problem?', hr_closed:'Straße gesperrt / gibt es nicht', hr_nobox:'Keine Briefkästen dort', hr_private:'Privatgelände / kein Zugang', hr_flyers:'Flyer reichen nicht', hr_toolong:'Route zu lang / Zeit reicht nicht', hr_gps:'Karte oder GPS stimmt nicht', hr_app:'Problem mit der App', hr_other:'Etwas anderes', helpText:'Beschreibung', helpTextPh:'Was genau ist los? Straße, Hausnummer …', helpSend:'An den Admin senden', helpSent:'Gesendet – der Admin prüft es.', helpPickReason:'Bitte wähle, was das Problem ist.', helpWriteText:'Bitte beschreibe kurz, was los ist.', helpMine:'Meine Meldungen', helpNone:'Noch keine Meldungen.', helpOpen:'wird geprüft', helpDone:'erledigt', helpAnswer:'Antwort', helpRouteLink:'Problem mit dieser Route melden', e_too_many_requests:'Du hast schon 10 offene Meldungen. Bitte warte auf die Antwort.', e_reason_required:'Bitte wähle, was das Problem ist.' });
Object.assign(T.ru, { needHelp:'Нужна помощь?', helpFaq:'Частые вопросы', helpProblem:'Проблема с маршрутом', helpProblemSub:'Админ увидит твоё сообщение и проверит. Ответ придёт сюда и в уведомления.', helpWhich:'Какой маршрут?', helpNoRoute:'Без конкретного маршрута', helpReason:'В чём проблема?', hr_closed:'Улица закрыта / её нет', hr_nobox:'Там нет почтовых ящиков', hr_private:'Частная территория / нет доступа', hr_flyers:'Не хватает флаеров', hr_toolong:'Маршрут слишком длинный / не хватает времени', hr_gps:'Карта или GPS показывает неверно', hr_app:'Проблема с приложением', hr_other:'Другое', helpText:'Описание', helpTextPh:'Что именно случилось? Улица, номер дома …', helpSend:'Отправить админу', helpSent:'Отправлено — админ проверит.', helpPickReason:'Выбери, в чём проблема.', helpWriteText:'Коротко опиши, что случилось.', helpMine:'Мои обращения', helpNone:'Обращений пока нет.', helpOpen:'проверяется', helpDone:'готово', helpAnswer:'Ответ', helpRouteLink:'Сообщить о проблеме с этим маршрутом', e_too_many_requests:'У тебя уже 10 открытых обращений. Дождись ответа.', e_reason_required:'Выбери, в чём проблема.' });
Object.assign(T.de, { helpInbox:'Hilfe-Meldungen', helpInboxN:'{n} offen', helpInboxNone:'Keine Meldungen.', helpFrom:'von {n}', helpOpenTask:'Auftrag öffnen', helpWhere:'Standort bei der Meldung', helpAnswerPh:'Antwort an den Mitarbeiter (optional)', helpClose:'Als erledigt markieren', helpAnswerTitle:'Antwort auf deine Meldung', helpShowDone:'Erledigte anzeigen' });
Object.assign(T.ru, { helpInbox:'Обращения работников', helpInboxN:'открыто: {n}', helpInboxNone:'Обращений нет.', helpFrom:'от {n}', helpOpenTask:'Открыть заказ', helpWhere:'Место при отправке', helpAnswerPh:'Ответ работнику (необязательно)', helpClose:'Отметить как готово', helpAnswerTitle:'Ответ на твоё обращение', helpShowDone:'Показать готовые' });
Object.assign(T.de, { navProblem:'Problem melden', navFinishSub:'Erst bis zum Ende, dann geht es weiter' });
Object.assign(T.ru, { navProblem:'Сообщить о проблеме', navFinishSub:'Сначала до конца, потом дальше' });
Object.assign(T.de, { rvLoading:'GPS-Spuren werden geladen …' });
Object.assign(T.ru, { rvLoading:'Загружаются GPS-треки …' });
Object.assign(T.de, { daysNoOrder:'Ohne Auftrag' });
Object.assign(T.ru, { daysNoOrder:'Без заказа' });
Object.assign(T.de, { zLabel:'Zensus 2022', zLine:'{hh} Haushalte', zDiff:'unsere Schätzung {d} %', zHint:'Offizielle Haushalte entlang der Routen, Stand 2022' });
Object.assign(T.ru, { zLabel:'Перепись 2022', zLine:'{hh} домохозяйств', zDiff:'наша оценка {d} %', zHint:'Официальные домохозяйства вдоль маршрутов, на 2022 год' });
Object.assign(T.de, { helpAutoAnswer:'Automatische Antwort' });
Object.assign(T.ru, { helpAutoAnswer:'Автоответ' });
Object.assign(T.de, { routeLineW:'{km} · {mb} Briefkästen', dayHintW:'Geplant: {n} Arbeitstag(e)' });
Object.assign(T.ru, { routeLineW:'{km} · {mb} ящиков', dayHintW:'По плану: {n} раб. дн.' });
Object.assign(T.de, { botTitle:"Vorschlag von Claude", botWriting:"Claude schreibt einen Vorschlag …", botFailed:"Kein Vorschlag", botForAdmin:"für dich", botNote:"Hinweis", botTake:"Übernehmen", botRedo:"Neu schreiben", botTitleSet:"Hilfe-Bot (Claude)", botOn:"Vorschläge von Claude für Meldungen", botHint:"Claude schreibt zu jeder offenen Meldung einen Antwort-Vorschlag. An den Mitarbeiter geht nichts, bis du die Antwort selbst abschickst.", botRules:"Deine Regeln für Claude", botRulesPh:"z. B. Ist ein Tor zu, das Stück auslassen. Fragen zu Geld und Stunden immer an mich." });
Object.assign(T.ru, { botTitle:"Вариант от Claude", botWriting:"Claude пишет вариант ответа …", botFailed:"Нет варианта", botForAdmin:"для тебя", botNote:"Заметка", botTake:"Взять", botRedo:"Написать заново", botTitleSet:"Бот помощи (Claude)", botOn:"Варианты ответа от Claude на обращения", botHint:"Claude пишет вариант ответа на каждое открытое обращение. Работнику ничего не уходит, пока ты сам не отправишь ответ.", botRules:"Твои правила для Claude", botRulesPh:"Например: если ворота закрыты, участок пропускаем. Вопросы про деньги и часы всегда ко мне." });
Object.assign(T.de, { introSec:'Kurzvideo', introBtn:'Video: So funktioniert die App', introT:'So funktioniert FlyerMap', introSub:'23 Sekunden, ohne Ton. Du findest das Video jederzeit unter „Brauchst du Hilfe?“.', introOk:'Verstanden', introErr:'Das Video lässt sich gerade nicht laden. Bitte später mit Internet noch einmal versuchen.' });
Object.assign(T.ru, { introSec:'Короткое видео', introBtn:'Видео: как работать с приложением', introT:'Как работать с FlyerMap', introSub:'23 секунды, без звука. Видео всегда можно открыть в разделе «Нужна помощь?».', introOk:'Понятно', introErr:'Видео сейчас не загружается. Попробуйте позже с интернетом.' });

Object.assign(T.de, { autoTourOn:'Im Umkreis reicht es nicht – Tour mit dem Auto durch {n} weitere Orte: {names}. Orte lassen sich unten entfernen.', autoTourNone:'Im Umkreis von 30 km gibt es keine weiteren Orte für eine Tour.' });

Object.assign(T.ru, { autoTourOn:'Рядом ящиков не хватает — тур на машине ещё через {n} мест: {names}. Места можно убрать ниже.', autoTourNone:'В радиусе 30 км нет других мест для тура.' });

Object.assign(T.de, { repOk:'Gemeldet. Stattdessen {n} Straße(n) in der Nähe mit ≈ {mb} Briefkästen zu deiner Route hinzugefügt.', repNone:'Gemeldet. In der Nähe gibt es keine Ersatzstraße – übrige Flyer bitte zum Startpunkt zurückbringen.', rvReported:'Gemeldet (nicht begehbar)' });

Object.assign(T.ru, { repOk:'Отправлено. Вместо этого в твой маршрут добавлено {n} улиц(ы) рядом, ≈ {mb} ящиков.', repNone:'Отправлено. Рядом нет улицы на замену — оставшиеся флаеры верни на стартовую точку.', rvReported:'Сообщено (пройти нельзя)' });

Object.assign(T.de, { autoCores:'Im Umkreis reicht es zu Fuß nicht – Tour mit dem Auto durch die dichten Ortskerne.' });

Object.assign(T.ru, { autoCores:'Пешком рядом не хватает — тур на машине по плотным центрам.' });
Object.assign(T.de, { autoTownsOn:'Im Umkreis reicht es nicht – nächste Orte dazugenommen: {names}. Orte lassen sich unten entfernen.', nearHint:'Hauptort komplett, was fehlt im nächsten Ort: {list}', nearTeamHint:'Hauptort komplett, was fehlt im nächsten Ort; jeder Ort wird unter allen Mitarbeitern aufgeteilt: {list}' });
Object.assign(T.ru, { autoTownsOn:'Рядом ящиков не хватает — добавлены ближайшие места: {names}. Места можно убрать ниже.', nearHint:'Основной город целиком, остаток в ближайшем месте: {list}', nearTeamHint:'Основной город целиком, остаток в ближайшем месте; каждое место делится на всех работников: {list}' });

// studio picker (Neuer Auftrag): studios of the firm's client as start addresses
Object.assign(T.de, { stPick:'Studio wählen', stTitle:'Studio als Startadresse', stSearch:'Ort oder Studio suchen', stSoon:'bald', stOpens:'Eröffnung {d}',
  stInfo:'{n} Studios · Stand {d}', stSync:'Liste aktualisieren', stSyncing:'Wird aktualisiert …', stSyncNew:'Neu: {list}', stSyncSame:'Liste ist aktuell – keine neuen Studios.', stSyncFail:'Aktualisieren hat nicht geklappt. Später noch einmal versuchen.' });
Object.assign(T.ru, { stPick:'Выбрать студию', stTitle:'Студия как адрес старта', stSearch:'Город или студия', stSoon:'скоро', stOpens:'открытие {d}',
  stInfo:'{n} студий · обновлено {d}', stSync:'Обновить список', stSyncing:'Обновляется …', stSyncNew:'Новые: {list}', stSyncSame:'Список актуален – новых студий нет.', stSyncFail:'Не удалось обновить. Попробуйте позже.' });

// reported pieces (orange): admin decision on the map
Object.assign(T.de, { rvRepOk:'Gemeldet · bestätigt', repAccept:'Bestätigen – bleibt draußen', repBack:'Zurück in die Route' });
Object.assign(T.ru, { rvRepOk:'Сообщено · подтверждено', repAccept:'Подтвердить – не раздавать', repBack:'Вернуть в маршрут' });

// zones (orders with several places, since 15.11.2026): every place its own zone, no rides between the places
Object.assign(T.de, { personN:'Person {n}', mainCityShort:'Hauptort', zonesHint:'Jeder Ort wird als eigene Zone geplant und unter allen Verteilern aufgeteilt. Zwischen den Orten wird nichts gezeichnet – die Verteiler fahren selbst hin.',
  coresZonesHint:'In jedem Ort nur die dichten Straßen – Ortsränder und Wege zwischen Weilern fallen weg.' });
Object.assign(T.ru, { personN:'Человек {n}', mainCityShort:'Основной город', zonesHint:'Каждый город планируется как отдельная зона и делится на всех работников. Между городами ничего не рисуется – работники едут туда сами.',
  coresZonesHint:'В каждом городе только плотные улицы – окраины и дороги между хуторами отпадают.' });

// deadline of an order ("fertig bis") – set by the admin, seen by the workers; later dates need the admin's approval
Object.assign(T.de, { deadline:'Fertig bis', deadlineW:'Fertig bis', dueBy:'bis {d}', deadlineDays:'= {d} Arbeitstage bis dahin (ohne Sonntag). Danach richtet sich der Plan.', deadlineNone:'Ohne Frist wird mit 2 Arbeitstagen geplant.',
  lateAsk:'Termine nach der Frist ({dl}): {dates}. Zustimmen?', lateOk:'Zustimmen', lateNo:'Ablehnen', lateNoQ:'Der Verteiler muss neue Termine bis {dl} wählen.', lateNoTitle:'Neue Termine nötig: {title}', lateNoBody:'Bitte Termine bis {dl} wählen.',
  stLateWait:'wartet auf Freigabe', lateWaitText:'Deine Termine liegen nach der Frist ({dl}). Der Admin muss zustimmen.', lateWarn:'Nach der Frist ({dl}) – der Admin muss zustimmen.', lateHint:'spätere Termine nur mit Zustimmung des Admins' });
Object.assign(T.ru, { deadline:'Сделать до', deadlineW:'Сделать до', dueBy:'до {d}', deadlineDays:'= {d} рабочих дн. до этой даты (без воскресений). По ним строится план.', deadlineNone:'Без срока план строится на 2 рабочих дня.',
  lateAsk:'Даты после срока ({dl}): {dates}. Одобрить?', lateOk:'Одобрить', lateNo:'Отклонить', lateNoQ:'Работнику придётся выбрать новые даты до {dl}.', lateNoTitle:'Нужны новые даты: {title}', lateNoBody:'Пожалуйста, выбери даты до {dl}.',
  stLateWait:'ждёт одобрения', lateWaitText:'Твои даты после срока ({dl}). Админ должен одобрить.', lateWarn:'После срока ({dl}) – нужно одобрение админа.', lateHint:'более поздние даты – только с одобрения админа' });
Object.assign(T.de, { lateBadge:'Termin nach Frist – zustimmen?' }); Object.assign(T.ru, { lateBadge:'Дата после срока – одобрить?' });
// free orders: one card per order, the route is picked inside (01.12.2026)
Object.assign(T.de, { openTasks:'Freie Aufträge', openTasksHint:'Hier ist noch niemand eingeteilt. Tippe auf einen Auftrag und wähle deine Route – die nächsten zu deinen Städten stehen oben.', openRoutesN:'{n} Routen frei', openNear:'≈ {km} km von {c}', openTask:'Freier Auftrag', openRoutesFree:'Freie Routen', openPickHint:'Alle freien Routen dieses Auftrags. Tippe auf eine Route, um sie anzusehen und zu übernehmen.', openDaysN:'{n} Tage' });
Object.assign(T.ru, { openTasks:'Свободные заказы', openTasksHint:'Сюда ещё никто не назначен. Нажми на заказ и выбери маршрут — ближайшие к твоим городам стоят сверху.', openRoutesN:'Свободно маршрутов: {n}', openNear:'≈ {km} км от {c}', openTask:'Свободный заказ', openRoutesFree:'Свободные маршруты', openPickHint:'Все свободные маршруты этого заказа. Нажми на маршрут, чтобы посмотреть и взять его.', openDaysN:'{n} дн.' });
// checkpoints: own zone, remove only a piece (01.12.2026)
Object.assign(T.de, { cpPiece:'Nur einen Abschnitt entfernen', cpPieceTitle:'Abschnitt entfernen', cpPieceHint:'Tippe die Stücke an, die aus dem Auftrag sollen.', cpPieceN:'{n} Stück(e) · {m}', cpPieceGo:'Entfernen', cpPartInfo:'Teilweise entfernt ({p} %)', cpRestorePart:'Entferntes wieder aufnehmen' });
Object.assign(T.ru, { cpPiece:'Убрать только отрезок', cpPieceTitle:'Убрать отрезок', cpPieceHint:'Нажми на куски, которые нужно убрать из заказа.', cpPieceN:'Кусков: {n} · {m}', cpPieceGo:'Убрать', cpPartInfo:'Частично убран ({p} %)', cpRestorePart:'Вернуть убранное' });
// cities of a distributor (01.12.2026)
Object.assign(T.de, { cityReq:'Stadt (Pflicht)', citiesEdit:'Städte ändern', cityAdd:'Stadt hinzufügen', noCityWarn:'Keine Stadt angegeben – freie Aufträge lassen sich nicht nach Nähe sortieren. Unten bei „Einstellungen“ hinzufügen.', cityNeeded:'Bitte gib mindestens eine Stadt an, in der du arbeiten kannst – dann siehst du die nächsten Aufträge zuerst.' });
Object.assign(T.ru, { cityReq:'Город (обязательно)', citiesEdit:'Изменить города', cityAdd:'Добавить город', noCityWarn:'Город не указан – свободные заказы нельзя отсортировать по близости. Добавьте ниже в «Настройках».', cityNeeded:'Укажи хотя бы один город, где можешь работать, – тогда ближайшие заказы будут сверху.' });
Object.assign(T.de, { cpTwin:'Rückweg auf derselben Straße ({m}) geht mit raus' });
Object.assign(T.ru, { cpTwin:'обратный проход по той же улице ({m}) тоже уберётся' });
Object.assign(T.de, { capOver:'Orte werden ganz genommen (nächste zuerst) – der letzte auch: {n} Flyer mehr als bestellt.' });
Object.assign(T.ru, { capOver:'Посёлки берутся целиком (ближайшие первыми), последний тоже: на {n} флаеров больше заказанного.' });
// admin login from the Supabase e-mail (01.12.2026)
Object.assign(T.de, { pwFirst:'Eigenes Passwort festlegen', pwFirstHint:'Damit meldest du dich künftig mit deiner E-Mail an.', pwForgot:'Passwort vergessen / noch keins?', pwMailNeed:'Bitte zuerst die E-Mail eingeben.', pwMailSent:'Link gesendet an {e} – bitte E-Mail öffnen.' });
Object.assign(T.ru, { pwFirst:'Задай свой пароль', pwFirstHint:'С ним ты будешь входить по своему e-mail.', pwForgot:'Забыли пароль / его ещё нет?', pwMailNeed:'Сначала введи e-mail.', pwMailSent:'Ссылка отправлена на {e} – открой письмо.' });
// pace under 60 % of the quota (02.12.2026)
Object.assign(T.de, { slowT:'Du bist zu langsam', slowQ:'In den letzten 30 Minuten nur {p} % der Quote. Wenn es keinen echten Grund gibt, bitte schneller verteilen.', slowOk:'Verstanden, ich beeile mich', slowWhy:'Es gibt einen Grund – melden' });
Object.assign(T.ru, { slowT:'Ты двигаешься слишком медленно', slowQ:'За последние 30 минут только {p} % квоты. Если нет уважительной причины – пожалуйста, ускорься.', slowOk:'Понял, ускоряюсь', slowWhy:'Есть причина – сообщить' });
// verified solutions of the help assistant (AI phase B, 02.12.2026)
Object.assign(T.de, { solTitle:'Geprüfte Lösungen', solSave:'Als Lösung speichern', solDraft:'Lösung: Entwurf', solApproved:'Lösung: freigegeben', solArchivedOne:'archiviert',
  solOutHint:'Was mit dem Entwurf von Claude passiert ist', solOut_taken:'Entwurf übernommen', solOut_edited:'Entwurf geändert', solOut_rejected:'Entwurf verworfen', solOut_no_draft:'ohne Entwurf',
  solReviewT:'Lösung prüfen', solReviewHint:'Persönliche Daten wurden automatisch entfernt. Das ist keine Garantie – bitte lies beide Texte und entferne alles, was auf eine Person, Adresse oder Firma hinweist.',
  solRemoved:'Entfernt: {k}', solScenario:'Situation', solAnswer:'Antwort', solChecked:'Ich habe beide Texte geprüft – keine persönlichen Daten.', solApprove:'Freigeben', solKeepDraft:'Als Entwurf behalten',
  solCleanedAgain:'Der Server hat im geänderten Text noch Daten entfernt – bitte nochmal prüfen.', solApprovedToast:'Lösung freigegeben',
  solDrafts:'Entwürfe', solApprovedList:'Freigegeben', solArchived:'Archiv', solCheck:'Prüfen und freigeben', solNewVersion:'Neue Version', solArchive:'Archivieren', solArchiveQ:'Diese Lösung wird nicht mehr verwendet.',
  solNone:'Noch keine Lösungen. Speichere eine aus einer erledigten Hilfe-Meldung.', solNotUsed:'Lösungen werden gesammelt und geprüft, aber noch nicht für Antworten genutzt. Das kommt im nächsten Schritt und wird vorher extra eingeschaltet.',
  solRm_link:'Links', solRm_email:'E-Mails', solRm_id:'IDs', solRm_iban:'IBAN', solRm_coords:'Koordinaten', solRm_phone:'Telefonnummern', solRm_address:'Adressen', solRm_name:'Namen',
  solErr_not_admin:'Nur Admins können Lösungen speichern.', solErr_review_outdated:'Der Text wurde inzwischen geändert – bitte nochmal prüfen.', solErr_personal_data_found:'Im Text sind noch persönliche Daten – bitte entfernen.',
  solErr_text_required:'Situation und Antwort dürfen nicht leer sein.', solErr_draft_exists:'Es gibt schon einen Entwurf dieser Lösung.', solErr_not_draft:'Diese Lösung ist schon freigegeben.' });
Object.assign(T.ru, { solTitle:'Проверенные решения', solSave:'Сохранить как решение', solDraft:'Решение: черновик', solApproved:'Решение: одобрено', solArchivedOne:'в архиве',
  solOutHint:'Что стало с черновиком Claude', solOut_taken:'черновик принят', solOut_edited:'черновик изменён', solOut_rejected:'черновик отклонён', solOut_no_draft:'без черновика',
  solReviewT:'Проверка решения', solReviewHint:'Личные данные удалены автоматически. Это не гарантия – прочитай оба текста и убери всё, что указывает на человека, адрес или фирму.',
  solRemoved:'Удалено: {k}', solScenario:'Ситуация', solAnswer:'Ответ', solChecked:'Я проверил оба текста – личных данных нет.', solApprove:'Одобрить', solKeepDraft:'Оставить черновиком',
  solCleanedAgain:'Сервер ещё удалил данные из изменённого текста – проверь ещё раз.', solApprovedToast:'Решение одобрено',
  solDrafts:'Черновики', solApprovedList:'Одобренные', solArchived:'Архив', solCheck:'Проверить и одобрить', solNewVersion:'Новая версия', solArchive:'В архив', solArchiveQ:'Это решение больше не будет использоваться.',
  solNone:'Решений пока нет. Сохрани решение из закрытой Hilfe-Meldung.', solNotUsed:'Решения собираются и проверяются, но в ответах пока не используются. Это следующий шаг, его включат отдельно.',
  solRm_link:'ссылки', solRm_email:'e-mail', solRm_id:'ID', solRm_iban:'IBAN', solRm_coords:'координаты', solRm_phone:'телефоны', solRm_address:'адреса', solRm_name:'имена',
  solErr_not_admin:'Сохранять решения могут только админы.', solErr_review_outdated:'Текст тем временем изменился – проверь ещё раз.', solErr_personal_data_found:'В тексте ещё есть личные данные – убери их.',
  solErr_text_required:'Ситуация и ответ не могут быть пустыми.', solErr_draft_exists:'Черновик этого решения уже есть.', solErr_not_draft:'Это решение уже одобрено.' });
// routes of the colleagues in the same order (02.12.2026)
Object.assign(T.de, { colRoutes:'Routen der Kollegen', colRouteOf:'Route von {n} · {p} % erledigt – lila gestrichelt = noch offen', colleague:'Kollege', colNone:'Keine Kollegen-Routen in diesem Auftrag.' });
Object.assign(T.ru, { colRoutes:'Маршруты коллег', colRouteOf:'Маршрут: {n} · пройдено {p} % – фиолетовый пунктир = ещё не пройдено', colleague:'коллега', colNone:'В этом заказе нет маршрутов коллег.' });
// the route map could not be opened (05.12.2026)
Object.assign(T.de, { rmapErr:'Die Routenkarte konnte nicht geöffnet werden.' });
Object.assign(T.ru, { rmapErr:'Не удалось открыть карту маршрутов.' });
Object.assign(T.de, { adminErr:'Fehler beim Anzeigen – bitte Screenshot an Asad schicken' });
Object.assign(T.ru, { adminErr:'Ошибка при показе — пришли скриншот Асаду' });
// route map info card on a phone (05.12.2026)
Object.assign(T.de, { rvMore:'Mehr', rvLess:'Weniger' });
Object.assign(T.ru, { rvMore:'Подробнее', rvLess:'Свернуть' });
// corrections of working time (05.12.2026)
Object.assign(T.de, { adjTitle:'Korrekturen der Arbeitszeit', adjBy:'{n} · {t}', adjAdd:'Arbeitszeit korrigieren', adjNow:'jetzt {h} Std.', adjPlus:'Hinzufügen', adjMinus:'Abziehen', adjHours:'Stunden', adjMins:'Minuten', adjReason:'Grund (Pflicht)', adjReasonPh:'z. B. GPS ausgefallen, hat laut Teamleiter bis 18:00 gearbeitet', adjNeedTime:'Bitte Stunden oder Minuten angeben.', adjNeedReason:'Bitte einen Grund angeben.', adjBelowZero:'So viel kann nicht abgezogen werden – die Arbeitszeit wäre unter 0.' });
Object.assign(T.ru, { adjTitle:'Исправления рабочего времени', adjBy:'{n} · {t}', adjAdd:'Исправить рабочее время', adjNow:'сейчас {h} ч', adjPlus:'Добавить', adjMinus:'Вычесть', adjHours:'Часы', adjMins:'Минуты', adjReason:'Причина (обязательно)', adjReasonPh:'напр. GPS не работал, по словам бригадира работал до 18:00', adjNeedTime:'Укажите часы или минуты.', adjNeedReason:'Укажите причину.', adjBelowZero:'Столько вычесть нельзя — рабочее время станет меньше 0.' });
Object.assign(T.de, { adjBadge:'korrigiert {m}' });
Object.assign(T.ru, { adjBadge:'исправлено {m}' });
// one-screen registration via the firm link (20.12.2026)
Object.assign(T.de, { joinFirm2:'Du wurdest von {name} eingeladen. Drei Angaben – fertig.', joinCity:'Deine Stadt (wo du arbeiten kannst)',
  haveLink:'Ich habe einen Link oder Firmencode', haveLinkHint:'Den Link vom Admin (z. B. aus WhatsApp) oder nur den Firmencode hier einfügen.',
  inviteMsg:'Hallo! Hier erstellst du in 1 Minute dein Konto für die Flyer-Verteilung – nur Name, Handynummer und Stadt: {link}' });
Object.assign(T.ru, { joinFirm2:'Вас пригласила фирма {name}. Три поля – и готово.', joinCity:'Ваш город (где можете работать)',
  haveLink:'У меня есть ссылка или код фирмы', haveLinkHint:'Вставьте ссылку от админа (например, из WhatsApp) или просто код фирмы.',
  inviteMsg:'Привет! Здесь за 1 минуту создаёшь аккаунт для раздачи флаеров – только имя, номер и город: {link}' });
// start address on the order (24.12.2026)
Object.assign(T.de, { startPoint:'Startpunkt', startAddrLoading:'Adresse wird gesucht …' });
Object.assign(T.ru, { startPoint:'Точка старта', startAddrLoading:'Ищем адрес …' });
// way added by the admin after the phone failed (26.12.2026)
Object.assign(T.de, { handTrack:'Spur nachgetragen von {n}' });
Object.assign(T.ru, { handTrack:'След внёс вручную: {n}' });
// 02.01.2027: shift closed by an admin during a pause
Object.assign(T.de, { closedT:'Schicht ist beendet', closedQ:'Deine Schicht wurde während der Pause beendet und endet um {t}. Wenn du weiterarbeitest, starte sie in „Aufträge“ neu, sonst zählt die Zeit nicht.' });
Object.assign(T.ru, { closedT:'Смена завершена', closedQ:'Твою смену завершили во время паузы, она заканчивается в {t}. Если работаешь дальше, запусти её заново в «Заказах», иначе время не засчитается.' });
// 02.01.2027: pace suggested from the statistics
Object.assign(T.de, { paceFoot:'Empfohlen zu Fuß: {m} m', paceFast:'Mit Rad oder Roller: {m} m', paceHint:'Aus {n} echten Schichten, wird laufend angepasst. Danach werden die Stunden berechnet.' });
Object.assign(T.ru, { paceFoot:'Рекомендуем пешком: {m} м', paceFast:'На велосипеде или самокате: {m} м', paceHint:'По {n} настоящим сменам, обновляется само. По этому темпу считаются часы.' });
