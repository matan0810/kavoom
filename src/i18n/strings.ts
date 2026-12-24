// Hebrew and English strings. Components get a t('key', ...args) function for the
// current language from useT() in state/SettingsContext.tsx.

export const LANGS = ['he', 'en'] as const;
export type Lang = (typeof LANGS)[number];
type Text = Record<Lang, string>;
// A text, or a function that makes one from numbers and names. Written as a method, so a
// function that takes particular arguments counts as an entry too.
type Entry = Text | { make(...args: readonly unknown[]): Text }['make'];

const one = (n: number, he1: string, he: string, en1: string, en: string): Text => ({
  he: n === 1 ? he1 : he,
  en: n === 1 ? en1 : en,
});

export const STRINGS = {
  tagline: {
    he: 'משאירים קו. לא נוגעים בכלום. האחרון שנשאר מנצח.',
    en: 'Leave a line. Touch nothing. Last one alive wins.',
  },
  tabLocal: { he: 'מכשיר אחד', en: 'One device' },
  tabOnline: { he: 'אונליין', en: 'Online' },
  players: { he: 'משתתפים', en: 'Players' },
  settings: { he: 'הגדרות', en: 'Settings' },
  length: { he: 'אורך משחק', en: 'Match length' },
  short: { he: 'קצר', en: 'Short' },
  normal: { he: 'רגיל', en: 'Normal' },
  long: { he: 'ארוך', en: 'Long' },
  botLevel: { he: 'רמת הבוטים', en: 'Bot level' },
  easy: { he: 'קל', en: 'Easy' },
  medium: { he: 'בינוני', en: 'Medium' },
  hard: { he: 'קשה', en: 'Hard' },
  powerups: { he: 'בונוסים', en: 'Power-ups' },
  on: { he: 'פעיל', en: 'On' },
  off: { he: 'כבוי', en: 'Off' },
  auto: { he: 'אוטומטי', en: 'Auto' },
  start: { he: 'התחל משחק', en: 'Start game' },
  needTwo: { he: 'צריך לפחות שני משתתפים.', en: 'At least two players are needed.' },
  startHint: (n: number, target: number, by2: boolean) => ({
    he: `${n} משתתפים, עד ${target} נקודות${by2 ? ' בהפרש 2' : ''}.`,
    en: `${n} players, first to ${target}${by2 ? ', win by 2' : ''}.`,
  }),
  howTitle: { he: 'איך משחקים', en: 'How to play' },
  helpButton: { he: 'איך משחקים?', en: 'How to play?' },
  rulesAimTitle: { he: 'המטרה', en: 'The aim' },
  rulesAim: {
    he: 'כל שחקן הוא קו שזז קדימה כל הזמן ומשאיר אחריו שובל. מי שנוגע בקיר או בשובל כלשהו, כולל השובל של עצמו, נפסל. מי שנשאר אחרון מנצח בסיבוב.',
    en: 'Every player is a line that keeps moving forward and leaves a trail. Touch a wall or any trail, your own included, and you are out. The last one left wins the round.',
  },
  rulesSteerTitle: { he: 'היגוי', en: 'Steering' },
  rulesSteer: {
    he: 'יש רק שני כיוונים: שמאלה וימינה, ביחס לכיוון שבו הקו נוסע. במכשיר אחד לכל שחקן שני מקשים משלו, ואפשר להחליף אותם ברשימת המשתתפים. בטלפון: הכפתורים שעל המסך, או נגיעה בצד ימין או שמאל של הזירה. באונליין: ← → או A D.',
    en: 'There are only two directions: left and right, relative to where your line is heading. On one device each player has two keys of their own, which you can change in the player list. On a phone: the buttons on the screen, or a touch on the left or right half of the arena. Online: ← → or A D.',
  },
  rulesGapsTitle: { he: 'חורים בשובל', en: 'Gaps' },
  rulesGaps: {
    he: 'מדי פעם נפתח בכל שובל חור קטן. אפשר לעבור דרכו, גם דרך שובל של מישהו אחר.',
    en: 'Every now and then a small gap opens in each trail. You can slip through it, someone else’s trail included.',
  },
  rulesScoreTitle: { he: 'ניקוד', en: 'Scoring' },
  rulesScore: {
    he: 'בכל פעם שמישהו נפסל, כל מי שעדיין במשחק מקבל נקודה, כך שמי שנשאר אחרון צובר הכי הרבה. התנגשות ראש בראש פוסלת את שניהם. אם השניים האחרונים נפסלים יחד, אף אחד מהם לא מקבל את הנקודה.',
    en: 'Each time someone is knocked out, everyone still in gets a point, so whoever lasts longest gathers the most. A head-on crash knocks out both. If the last two go out together, neither gets the point.',
  },
  rulesWin: {
    he: 'המשחק נגמר כשמישהו מגיע ליעד הנקודות. כש"ניצחון בהפרש 2" פעיל צריך גם להוביל בשתי נקודות, אחרת ממשיכים. היעד גדל לפי מספר המשתתפים, כך שמשחק נמשך בערך אותו זמן עם 2 שחקנים או עם 6.',
    en: 'The match ends when someone reaches the target. With "Win by 2" on, they also need a two-point lead, or play goes on. The target grows with the number of players, so a match takes about as long with 2 as with 6.',
  },
  rulesPowerTitle: { he: 'בונוסים', en: 'Power-ups' },
  rulesPower: {
    he: 'עוברים דרך עיגול כדי לאסוף אותו. צבע הטבעת אומר על מי הוא משפיע: ירוק עליך, אדום על היריבים, כחול על כולם. טבעת סביב הראש מראה כמה זמן נשאר לאפקט. איסוף של אותו אפקט שוב מתחיל את הזמן מחדש.',
    en: 'Drive through a circle to pick it up. Its ring shows who it affects: green you, red your rivals, blue everyone. A ring around a head shows how long an effect has left. Picking up the same effect again restarts its time.',
  },
  seconds: (n: number) => ({ he: `${n} שניות`, en: `${n} s` }),
  pu_fast: { he: 'טורבו', en: 'Turbo' },
  pu_fast_what: { he: 'אתה נוסע מהר יותר.', en: 'You go faster.' },
  pu_slow: { he: 'האטה', en: 'Slow' },
  pu_slow_what: {
    he: 'אתה נוסע לאט יותר, וקל יותר להתחמק.',
    en: 'You go slower, which makes dodging easier.',
  },
  pu_thin: { he: 'קו דק', en: 'Thin line' },
  pu_thin_what: {
    he: 'הקו שלך דק יותר, וקל לעבור במקומות צרים.',
    en: 'Your line is thinner and slips through tight spots.',
  },
  pu_ghost: { he: 'רוח רפאים', en: 'Ghost' },
  pu_ghost_what: {
    he: 'לא משאיר שובל ועובר דרך שובלים. הקירות עדיין פוסלים.',
    en: 'You leave no trail and pass through trails. Walls still knock you out.',
  },
  pu_fastOthers: { he: 'טורבו ליריבים', en: 'Turbo for rivals' },
  pu_fastOthers_what: { he: 'כל היריבים נוסעים מהר יותר.', en: 'All your rivals go faster.' },
  pu_thickOthers: { he: 'קו עבה ליריבים', en: 'Thick line for rivals' },
  pu_thickOthers_what: { he: 'הקווים של היריבים מתעבים.', en: 'Your rivals’ lines get thicker.' },
  pu_reverseOthers: { he: 'היפוך מקשים', en: 'Reversed keys' },
  pu_reverseOthers_what: {
    he: 'אצל היריבים שמאלה וימינה מתחלפים.',
    en: 'Left and right swap for your rivals.',
  },
  pu_clear: { he: 'ניקוי', en: 'Clear' },
  pu_clear_what: { he: 'כל השובלים נמחקים מהזירה.', en: 'Every trail is wiped off the arena.' },
  pu_wrap: { he: 'קירות פתוחים', en: 'Open walls' },
  pu_wrap_what: {
    he: 'יוצאים מצד אחד ונכנסים מהצד השני. מסגרת מקווקוות מראה שזה פעיל.',
    en: 'Leave one side and come back on the other. A dashed border shows it is on.',
  },
  rulesOnlineTitle: { he: 'אונליין', en: 'Online' },
  rulesOnline: {
    he: 'השרת הוא השופט: הוא מחליט מי נפסל ומתי. אם החיבור נופל, המקום שלך נשמר והמשחק מחזיר אותך אליו. אם מישהו עוזב באמצע, המארח קובע מה קורה: בוט ממשיך את הקו שלו, או שהקו יוצא מהמשחק.',
    en: 'The server is the referee: it decides who is out and when. If your connection drops, your seat is kept and the game takes you back to it. If someone leaves mid-match, the host decides: a bot plays their line on, or the line leaves the game.',
  },
  modeOff: { he: 'כבוי', en: 'Off' },
  modeHuman: { he: 'שחקן', en: 'Player' },
  modeBot: { he: 'בוט', en: 'Bot' },
  left: { he: 'שמאלה', en: 'Left' },
  right: { he: 'ימינה', en: 'Right' },
  keySpace: { he: 'רווח', en: 'Space' },
  pressKey: { he: 'הקש מקש', en: 'Press a key' },
  pickColor: { he: 'בחירת צבע', en: 'Choose colour' },
  playerName: (n: number) => ({ he: `שם שחקן ${n}`, en: `Player ${n} name` }),
  moreSettings: { he: 'קול ומסך', en: 'Sound & display' },
  sound: { he: 'צליל', en: 'Sound' },
  volume: { he: 'עוצמה', en: 'Volume' },
  shake: { he: 'רעידות', en: 'Shake and vibration' },
  pads: { he: 'כפתורי מגע', en: 'Touch buttons' },
  fullscreen: { he: 'מסך מלא', en: 'Full screen' },
  close: { he: 'סגור', en: 'Close' },
  round: (n: number) => ({ he: `סיבוב ${n}`, en: `Round ${n}` }),
  target: (n: number, by2: boolean) => ({
    he: `עד ${n} נקודות${by2 ? ', בהפרש 2' : ''}`,
    en: `First to ${n}${by2 ? ', win by 2' : ''}`,
  }),
  custom: { he: 'אחר', en: 'Other' },
  customTarget: { he: 'נקודות לניצחון', en: 'Points to win' },
  winBy2: { he: 'ניצחון בהפרש 2', en: 'Win by 2' },
  pause: { he: 'השהה', en: 'Pause' },
  resume: { he: 'המשך', en: 'Resume' },
  menu: { he: 'תפריט', en: 'Menu' },
  leave: { he: 'עזוב', en: 'Leave' },
  paused: { he: 'המשחק מושהה', en: 'Paused' },
  pausedText: { he: 'רווח ממשיך את המשחק.', en: 'Space resumes the game.' },
  gameMenu: { he: 'תפריט המשחק', en: 'Game menu' },
  mainMenu: { he: 'תפריט ראשי', en: 'Main menu' },
  quitTitle: { he: 'לצאת מהמשחק?', en: 'Quit this match?' },
  quitText: { he: 'הניקוד של המשחק הנוכחי יימחק.', en: 'The current score will be lost.' },
  keepPlaying: { he: 'המשך לשחק', en: 'Keep playing' },
  quitYes: { he: 'צא לתפריט', en: 'Quit to menu' },
  whenLeaving: { he: 'מי שעוזב באמצע', en: 'Someone leaves mid-match' },
  leaversBot: { he: 'בוט ממשיך', en: 'A bot plays on' },
  leaversOut: { he: 'הקו יוצא', en: 'Their line leaves' },
  leftGame: { he: 'יצא', en: 'left' },
  leaveTextOut: {
    he: 'הקו שלך ייצא מהמשחק, והנקודות שלך יישארו בטבלה.',
    en: 'Your line leaves the game, and your points stay on the board.',
  },
  leaveTitle: { he: 'לעזוב את החדר?', en: 'Leave the room?' },
  leaveText: {
    he: 'בוט ינהג בקו שלך עד סוף המשחק.',
    en: 'A bot will steer your line for the rest of the match.',
  },
  leaveYes: { he: 'עזוב חדר', en: 'Leave room' },
  roundOf: (name: string) => ({ he: `הסיבוב של ${name}`, en: `${name} takes the round` }),
  draw: { he: 'תיקו, אף אחד לא שרד', en: 'Draw. Nobody survived' },
  spaceNext: { he: 'רווח לסיבוב הבא', en: 'Space for the next round' },
  nextSoon: { he: 'הסיבוב הבא מתחיל מיד', en: 'Next round starts in a moment' },
  outPlace: (n: number) => ({
    he: `נפסלת במקום ${n}`,
    en: `Out in ${['1st', '2nd', '3rd'][n - 1] ?? `${n}th`} place`,
  }),
  weakSignal: { he: 'חיבור חלש', en: 'Weak connection' },
  fastForward: { he: 'הבוטים מסיימים מהר', en: 'Bots finish fast' },
  wonMatch: (name: string) => ({ he: `${name} ניצח במשחק`, en: `${name} wins the match` }),
  afterRounds: (n: number) =>
    one(n, 'אחרי סיבוב אחד', `אחרי ${n} סיבובים`, 'After 1 round', `After ${n} rounds`),
  rematch: { he: 'משחק חוזר', en: 'Rematch' },
  backToRoom: { he: 'חזרה לחדר', en: 'Back to room' },
  hostCanRematch: { he: 'המארח יכול להתחיל משחק חוזר.', en: 'The host can start a rematch.' },
  you: { he: 'אתה', en: 'You' },
  yourName: { he: 'השם שלך', en: 'Your name' },
  player: { he: 'שחקן', en: 'Player' },
  record: (wins: number, matches: number, best: number) => ({
    he: `השיא שלך: ${wins} ניצחונות מתוך ${matches} משחקים · רצף שיא ${best}`,
    en: `Your record: ${wins} wins in ${matches} matches · best streak ${best}`,
  }),
  backToRoomCode: (code: string) => ({ he: `חזרה לחדר ${code}`, en: `Back to room ${code}` }),
  returning: { he: 'חוזרים לחדר…', en: 'Going back to your room…' },
  quickGame: { he: 'משחק מהיר', en: 'Quick game' },
  quickGameHint: {
    he: 'מצטרפים למי שמחפש משחק עכשיו.',
    en: 'Join whoever is looking for a game right now.',
  },
  lookingForPlayers: {
    he: 'מחפשים שחקנים… אפשר גם להוסיף בוט ולהתחיל.',
    en: 'Looking for players… you can also add a bot and start.',
  },
  startsIn: (n: number) => ({ he: `המשחק מתחיל בעוד ${n}…`, en: `Starting in ${n}…` }),
  roomDoor: { he: 'כניסה לחדר', en: 'Room door' },
  doorOpen: { he: 'פתוחה', en: 'Open' },
  doorLocked: { he: 'נעולה', en: 'Locked' },
  errLocked: { he: 'החדר נעול.', en: 'The room is locked.' },
  errKicked: { he: 'המארח הוציא אותך מהחדר.', en: 'The host removed you from the room.' },
  createRoom: { he: 'חדר לחברים', en: 'Room for friends' },
  joinRoom: { he: 'הצטרף', en: 'Join' },
  roomCode: { he: 'קוד חדר', en: 'Room code' },
  room: (code: string) => ({ he: `חדר ${code}`, en: `Room ${code}` }),
  share: { he: 'הזמן חברים', en: 'Invite friends' },
  shareText: (code: string) => ({
    he: `בואו לשחק איתי KAVOOM! קוד החדר: ${code}`,
    en: `Come play KAVOOM with me! Room code: ${code}`,
  }),
  copyLink: { he: 'העתק קישור', en: 'Copy link' },
  copied: { he: 'הועתק', en: 'Copied' },
  host: { he: 'מארח', en: 'Host' },
  botName: { he: 'שם הבוט', en: 'Bot name' },
  addBot: { he: 'הוסף בוט', en: 'Add bot' },
  remove: { he: 'הסר', en: 'Remove' },
  away: { he: 'מנותק', en: 'Away' },
  waitingHost: { he: 'ממתינים שהמארח יתחיל.', en: 'Waiting for the host to start.' },
  matchRunning: { he: 'משחק רץ כרגע בחדר.', en: 'A match is running in this room.' },
  connecting: { he: 'מתחבר…', en: 'Connecting…' },
  updateReady: { he: 'גרסה חדשה מוכנה', en: 'A new version is ready' },
  updateLoad: { he: 'רענן', en: 'Reload' },
  offline: {
    he: 'אין חיבור לאינטרנט. משחק במכשיר אחד עובד גם בלי רשת.',
    en: 'No internet connection. One-device play works without it.',
  },
  reconnecting: { he: 'החיבור נפל, מתחבר מחדש…', en: 'Connection lost, reconnecting…' },
  lost: { he: 'החיבור לשרת אבד.', en: 'Lost connection to the server.' },
  noServer: {
    he: 'אין חיבור לשרת המשחק. אונליין עובד רק כשהמשחק רץ מהשרת שלו.',
    en: 'Cannot reach the game server. Online play works only when the game runs from its own server.',
  },
  errNoroom: { he: 'לא נמצא חדר עם הקוד הזה.', en: 'No room with that code.' },
  errFull: { he: 'החדר מלא.', en: 'The room is full.' },
  errBusy: { he: 'השרת עמוס כרגע.', en: 'The server is busy right now.' },
  onlineKeys: {
    he: 'במקלדת: ← → או A D. בטלפון: כפתורי מגע.',
    en: 'Keyboard: ← → or A D. Phone: touch buttons.',
  },
} satisfies Record<string, Entry>;

export type StringKey = keyof typeof STRINGS;
// What a text needs besides its key: nothing for most, the function's arguments for the rest.
type ArgsOf<K extends StringKey> = (typeof STRINGS)[K] extends (...args: infer A) => Text ? A : [];
export type Translate = <K extends StringKey>(key: K, ...args: ArgsOf<K>) => string;

export function translate<K extends StringKey>(lang: Lang, key: K, ...args: ArgsOf<K>): string {
  const entry: Entry = STRINGS[key];
  return (typeof entry === 'function' ? entry(...args) : entry)[lang];
}
