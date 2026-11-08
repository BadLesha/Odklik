// Built-in starter templates. Used when the AI provider is not configured or the owner prefers them.
// They go through exactly the same review-and-confirm editor as AI proposals.
import type { SetupPayload } from '@shared/setupSchema';

export type LocationKind = 'cafe' | 'restaurant' | 'bakery' | 'other';

type Item = SetupPayload['checklists'][number]['items'][number];
const it = (title: string, opts: Partial<Item> = {}): Item => ({
  title,
  description: '',
  position: null,
  due_time: null,
  priority: 'normal',
  requires_photo: false,
  requires_approval: false,
  ...opts,
});

const hygieneNote =
  'Návrh formulára. Limity sú len orientačné – musí ich overiť a schváliť majiteľ alebo zodpovedná osoba.';

const fridgeLog: SetupPayload['log_forms'][number] = {
  name: 'Teplota chladničky',
  description: hygieneNote,
  fields: [
    { key: 'zariadenie', label: 'Zariadenie', type: 'text', unit: null, min: null, max: null, required: true },
    { key: 'teplota', label: 'Teplota', type: 'number', unit: '°C', min: 0, max: 5, required: true },
  ],
};

const cafe = (): SetupPayload => ({
  positions: [
    { name: 'Barista', description: 'Príprava kávy a nápojov, starostlivosť o kávovar' },
    { name: 'Čašník', description: 'Obsluha hostí, pokladňa, čistota sály' },
    { name: 'Vedúci zmeny', description: 'Koordinácia zmeny, kontrola úloh, odovzdávka' },
  ],
  checklists: [
    {
      name: 'Otvorenie',
      day_part: 'opening',
      items: [
        it('Zapnúť kávovar a mlynček, nechať nahriať', { position: 'Barista', due_time: '06:45' }),
        it('Kalibrácia espressa – skúšobná dávka', { position: 'Barista', due_time: '06:55' }),
        it('Skontrolovať teploty chladničiek a zapísať', { priority: 'high', due_time: '07:00' }),
        it('Doplniť mlieko, cukor, servítky', { position: 'Čašník' }),
        it('Pripraviť pokladňu a drobné', { position: 'Čašník', due_time: '07:00' }),
        it('Vystaviť dezerty do vitríny', { position: 'Čašník', requires_photo: true }),
      ],
    },
    {
      name: 'Počas dňa',
      day_part: 'during',
      items: [
        it('Utrieť stoly a skontrolovať toalety', { position: 'Čašník', due_time: '12:00' }),
        it('Vyprázdniť odpadkové koše', { due_time: '14:00' }),
        it('Kontrola zásob na popoludnie', { position: 'Vedúci zmeny', due_time: '15:00' }),
      ],
    },
    {
      name: 'Zatvorenie',
      day_part: 'closing',
      items: [
        it('Vyčistiť kávovar a portafiltre (backflush)', { position: 'Barista', priority: 'high', requires_photo: true }),
        it('Vyčistiť parnú trysku a nádoby na mlieko', { position: 'Barista' }),
        it('Uložiť a označiť otvorené potraviny', { priority: 'high' }),
        it('Uzávierka pokladne', { position: 'Vedúci zmeny', requires_approval: true }),
        it('Umyť podlahu a vyniesť odpad'),
        it('Vypnúť spotrebiče a zamknúť', { position: 'Vedúci zmeny', priority: 'high' }),
      ],
    },
  ],
  recurring_tasks: [
    { ...it('Odvápnenie kávovaru', { position: 'Barista' }), recurrence: 'weekly', weekdays: [1] },
    { ...it('Generálne upratanie chladničiek', { priority: 'high' }), recurrence: 'weekly', weekdays: [3] },
    { ...it('Objednávka kávy a mlieka', { position: 'Vedúci zmeny' }), recurrence: 'weekly', weekdays: [4] },
  ],
  trainings: [
    {
      title: 'Prvý deň v kaviarni',
      description: 'Základná orientácia pre nového kolegu',
      position: null,
      steps: [
        { title: 'Prehliadka prevádzky', body: 'Kde je sklad, šatňa, lekárnička, hasiaci prístroj a únikové východy.' },
        { title: 'Hygiena rúk a pracovný odev', body: 'Kedy si umývať ruky, kde sú dezinfekcie, ako nosiť zástera a vlasy.' },
        { title: 'Ako používať Odklik', body: 'Moje úlohy, odškrtnutie úlohy, nahlásenie problému a odovzdávka zmeny.' },
      ],
    },
    {
      title: 'Príprava espressa',
      description: 'Štandard prípravy kávy v našej prevádzke',
      position: 'Barista',
      steps: [
        { title: 'Dávkovanie a tampovanie', body: 'Odvážiť dávku, rovnomerne rozložiť, tampovať kolmo.' },
        { title: 'Extrakcia', body: 'Sledovať čas extrakcie a výťažnosť podľa receptu na tabuli.' },
        { title: 'Napeňovanie mlieka', body: 'Odvzdušniť trysku, napeniť do správnej teploty, trysku vždy utrieť.' },
      ],
    },
  ],
  log_forms: [fridgeLog],
});

const restaurant = (): SetupPayload => ({
  positions: [
    { name: 'Kuchár', description: 'Príprava jedál, mise en place, čistota kuchyne' },
    { name: 'Čašník', description: 'Obsluha hostí a sály' },
    { name: 'Pomocná sila', description: 'Umývanie riadu, upratovanie, príprava surovín' },
    { name: 'Vedúci zmeny', description: 'Koordinácia zmeny a kontrola' },
  ],
  checklists: [
    {
      name: 'Otvorenie',
      day_part: 'opening',
      items: [
        it('Skontrolovať teploty chladiacich zariadení a zapísať', { priority: 'high', position: 'Kuchár', due_time: '09:30' }),
        it('Prevziať a skontrolovať dodávku tovaru', { position: 'Kuchár' }),
        it('Mise en place podľa denného menu', { position: 'Kuchár', due_time: '10:45' }),
        it('Prestrieť stoly a skontrolovať sálu', { position: 'Čašník', due_time: '10:45' }),
        it('Pripraviť pokladňu', { position: 'Čašník' }),
      ],
    },
    {
      name: 'Počas dňa',
      day_part: 'during',
      items: [
        it('Priebežne čistiť pracovné plochy', { position: 'Kuchár' }),
        it('Kontrola toaliet', { position: 'Pomocná sila', due_time: '13:00' }),
        it('Doplniť zásoby na večer', { position: 'Vedúci zmeny', due_time: '16:00' }),
      ],
    },
    {
      name: 'Zatvorenie',
      day_part: 'closing',
      items: [
        it('Označiť a uskladniť potraviny', { position: 'Kuchár', priority: 'high' }),
        it('Vyčistiť sporáky, gril a fritézu', { position: 'Kuchár', requires_photo: true }),
        it('Umyť riad a vyčistiť umývačku', { position: 'Pomocná sila' }),
        it('Uzávierka pokladne', { position: 'Vedúci zmeny', requires_approval: true }),
        it('Vypnúť plyn a spotrebiče, zamknúť', { position: 'Vedúci zmeny', priority: 'high' }),
      ],
    },
  ],
  recurring_tasks: [
    { ...it('Výmena oleja vo fritéze', { position: 'Kuchár' }), recurrence: 'weekly', weekdays: [2, 5] },
    { ...it('Generálne upratanie skladu', { position: 'Pomocná sila' }), recurrence: 'weekly', weekdays: [1] },
    { ...it('Inventúra mäsa a rýb', { position: 'Vedúci zmeny' }), recurrence: 'weekly', weekdays: [4] },
  ],
  trainings: [
    {
      title: 'Prvý deň v reštaurácii',
      description: 'Orientácia a bezpečnosť',
      position: null,
      steps: [
        { title: 'Prehliadka a bezpečnosť', body: 'Únikové východy, hasiaci prístroj, lekárnička, uzáver plynu.' },
        { title: 'Hygiena', body: 'Umývanie rúk, oddelenie surových a hotových potravín, farebné dosky.' },
        { title: 'Ako používať Odklik', body: 'Moje úlohy, checklisty, hlásenia a odovzdávka zmeny.' },
      ],
    },
    {
      title: 'Obsluha hostí',
      description: 'Štandard obsluhy',
      position: 'Čašník',
      steps: [
        { title: 'Privítanie', body: 'Pozdraviť do 1 minúty, ponúknuť menu a nápoje.' },
        { title: 'Alergény', body: 'Pri otázke na alergény vždy overiť v kuchyni, nehádať.' },
      ],
    },
  ],
  log_forms: [fridgeLog],
});

const bakery = (): SetupPayload => ({
  positions: [
    { name: 'Cukrár', description: 'Výroba zákuskov a koláčov' },
    { name: 'Predavač', description: 'Predaj, vitrína, pokladňa' },
    { name: 'Vedúci zmeny', description: 'Koordinácia a kontrola' },
  ],
  checklists: [
    {
      name: 'Otvorenie',
      day_part: 'opening',
      items: [
        it('Skontrolovať teploty vitrín a chladničiek', { priority: 'high', due_time: '07:30' }),
        it('Naplniť vitrínu a označiť ceny', { position: 'Predavač', requires_photo: true, due_time: '07:45' }),
        it('Pripraviť pokladňu', { position: 'Predavač' }),
        it('Skontrolovať exspirácie surovín', { position: 'Cukrár' }),
      ],
    },
    {
      name: 'Zatvorenie',
      day_part: 'closing',
      items: [
        it('Vyprázdniť a vyčistiť vitrínu', { position: 'Predavač', requires_photo: true }),
        it('Zapísať neodpredaný tovar', { position: 'Predavač' }),
        it('Vyčistiť pracovné plochy a nástroje', { position: 'Cukrár', priority: 'high' }),
        it('Uzávierka pokladne', { position: 'Vedúci zmeny', requires_approval: true }),
      ],
    },
  ],
  recurring_tasks: [
    { ...it('Objednávka surovín', { position: 'Vedúci zmeny' }), recurrence: 'weekly', weekdays: [1, 4] },
    { ...it('Hĺbkové čistenie mraziaka', { position: 'Cukrár' }), recurrence: 'weekly', weekdays: [7] },
  ],
  trainings: [
    {
      title: 'Prvý deň v cukrárni',
      description: 'Orientácia',
      position: null,
      steps: [
        { title: 'Prehliadka prevádzky', body: 'Sklad, chladiace boxy, šatňa, bezpečnosť.' },
        { title: 'Alergény', body: 'Kde nájsť zoznam alergénov a ako odpovedať zákazníkom.' },
        { title: 'Ako používať Odklik', body: 'Moje úlohy, hlásenia a odovzdávka zmeny.' },
      ],
    },
  ],
  log_forms: [fridgeLog],
});

export function templatePayload(kind: LocationKind): SetupPayload {
  switch (kind) {
    case 'restaurant':
      return restaurant();
    case 'bakery':
      return bakery();
    default:
      return cafe();
  }
}
