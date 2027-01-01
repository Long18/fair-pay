import { DRAWN, FLYING, HANGING, WORN, type Point } from "./art";

interface FlyOptions { x?: number; y?: number; dx?: number; dy?: number; seconds?: number; linger?: boolean }

/** What an act can do. Offsets count from the free spot the balloon found; every wait ends the act when it is called off. */
export interface Actor {
  /** 1 or -1, picked per act, so the same act does not always go the same way. */
  side: number;
  wait(seconds: number): Promise<void>;
  /** Says one of the lines in the person's language. */
  say(vi: string[], en: string[]): void;
  hush(): void;
  move(dx: number, dy: number): void;
  turn(degrees: number): void;
  size(scale: number): void;
  /** Above 1 tall and thin, below 1 flat. */
  stretch(amount: number): void;
  string(length: number): void;
  shake(pixels: number): void;
  fade(opacity: number): void;
  bounce(): void;
  hang(what: keyof typeof HANGING): void;
  wear(what: keyof typeof WORN): void;
  draw(shape: Point[] | ((time: number) => Point[])): void;
  /** Leads the loose end of the string; `knot` is where it is tied. */
  lead(end: (time: number, knot: Point) => Point): void;
  /** Lets go of the string after `draw` or `lead`. */
  relax(): void;
  tug(pixels?: number): void;
  shakeHead(): Promise<void>;
  /** Waits for the mouse to come close, or for `max` seconds. */
  untilNear(min: number, max: number): Promise<void>;
  somersault(): Promise<void>;
  reappear(dx: number): void;
  deflate(): Promise<void>;
  fly(what: keyof typeof FLYING, options?: FlyOptions): void;
  cloudOfDust(): void;
  confetti(pieces: number): void;
  /** Rests upright so there is time to press it. */
  pose(seconds?: number): Promise<void>;
}

export type ActKind = "string" | "thing" | "body" | "costume" | "scene";
export interface Act { id: string; kind: ActKind; play(a: Actor): Promise<void> }

const between = (min: number, max: number) => min + Math.random() * (max - min);

/** Ids are kept on the device to avoid repeats: rename one and it simply counts as new. */
export const ACTS: Act[] = [
  /* ---- the string ---- */
  { id: "beckon", kind: "string", async play(a) {
    a.turn(24); a.string(46);
    a.say(["Lại đây,\ncó cái này hay lắm", "Ê, ê,\nlại đây chút"], ["Come here,\nI’ve got something", "Psst,\nover here"]);
    a.lead((t, k) => { const u = (1 - Math.cos(t * 6.5)) / 2; return [k[0] - 34 + 26 * u, k[1] + 22 - 40 * u]; });
    await a.untilNear(1.9, 4);
    a.relax(); a.hush(); a.turn(-10); a.stretch(0.86); a.move(a.side * 88, 0); await a.wait(0.5);
    a.move(0, 0); a.turn(0); a.bounce();
    a.say(["Ú òa!\nBấm vào tôi xem"], ["Peekaboo!\nGo on, tap me"]);
    await a.pose();
  } },
  { id: "dont-pull", kind: "string", async play(a) {
    a.hang("ring"); await a.wait(0.9);
    a.say(["Kéo dây này\nlà có chuyện đó", "Cái gì cũng được,\nđừng kéo dây"], ["Pull this and\nsomething happens", "Anything but\nthe string, please"]);
    await a.shakeHead(); await a.wait(2.2);
    a.say(["Đừng nha…"], ["Please don’t…"]); a.tug(); await a.wait(1.3); a.tug();
    await a.pose(2);
  } },
  { id: "lasso", kind: "string", async play(a) {
    a.string(40); a.say(["Yee haa!", "Bắt được bạn rồi"], ["Yee-haw!", "Gotcha"]);
    a.lead((t, k) => [k[0] + Math.cos(t * 11) * 34, k[1] + 6 + Math.sin(t * 11) * 13]);
    for (let i = 0; i < 5; i++) { a.turn(i % 2 ? 7 : -7); await a.wait(0.5); }
    a.relax(); await a.pose();
  } },
  { id: "question", kind: "string", async play(a) {
    a.draw(DRAWN.ask); a.hang("dot"); await a.wait(0.6);
    a.turn(9); a.say(["Biết tôi\nlà gì không?", "Đố bạn tôi\ngiấu gì bên trong"], ["Guess\nwhat I am?", "Guess what\nI’m hiding"]);
    await a.pose(4);
  } },
  { id: "heart", kind: "string", async play(a) {
    a.draw(DRAWN.heart); await a.wait(0.8); a.say(["Tặng bạn nè", "Cho bạn đó"], ["This is for you", "Here you go"]);
    for (let i = 0; i < 4; i++) { a.fly("heart", { dx: between(-40, 40), dy: -46, seconds: 1.3 }); await a.wait(0.35); }
    await a.pose();
  } },
  { id: "spring", kind: "string", async play(a) {
    a.draw(DRAWN.coil); a.say(["Boing!", "Nhún nhún nè"], ["Boing!", "Bouncy, bouncy"]);
    for (let i = 0; i < 5; i++) { a.move(0, i % 2 ? 6 : -12); a.stretch(i % 2 ? 0.84 : 1.1); await a.wait(0.32); }
    a.stretch(1); a.move(0, 0); await a.pose();
  } },
  { id: "arrow", kind: "string", async play(a) {
    a.draw(DRAWN.up); await a.wait(0.6); a.say(["Bấm đây nè", "Ở đây, ở đây"], ["Right here", "Here, here"]);
    for (let i = 0; i < 4; i++) { a.size(i % 2 ? 1 : 1.12); await a.wait(0.35); }
    a.size(1); await a.pose();
  } },
  { id: "jump-rope", kind: "string", async play(a) {
    a.string(44); a.lead((t, k) => [k[0] + Math.sin(t * 7) * 30, k[1] + 14 + Math.cos(t * 7) * 20]);
    for (let i = 1; i < 7; i++) {
      a.move(0, -12); a.stretch(1.08); await a.wait(0.24);
      a.move(0, 4); a.stretch(0.88); await a.wait(0.21); a.say([String(i)], [String(i)]);
    }
    a.relax(); a.stretch(1); a.move(0, 0); a.say(["Mệt quá!\nTới bạn đó"], ["Phew!\nYour turn"]); await a.pose();
  } },
  { id: "smile", kind: "string", async play(a) {
    a.draw(DRAWN.smile); await a.wait(0.5); a.say(["Cười cái coi", "Hôm nay bạn\nổn không?"], ["Give us a smile", "How’s your\nday going?"]);
    for (const angle of [-9, 9, -9, 0]) { a.turn(angle); await a.wait(0.4); }
    await a.pose();
  } },
  { id: "wag", kind: "string", async play(a) {
    a.string(34); a.turn(-14); a.lead((t, k) => [k[0] + 20 + Math.sin(t * 20) * 13, k[1] + 12]);
    a.say(["Bạn tới rồi!", "Vui quá vui quá"], ["You’re here!", "So happy, so happy"]);
    for (let i = 0; i < 6; i++) { a.move(0, i % 2 ? 0 : -5); await a.wait(0.3); }
    a.relax(); a.turn(0); await a.pose();
  } },

  /* ---- something on the string ---- */
  { id: "gift", kind: "thing", async play(a) {
    a.hang("gift"); await a.wait(0.8); a.say(["Có quà nè", "Mở ra thử đi"], ["I brought a gift", "Go on, open it"]);
    for (let i = 0; i < 3; i++) { a.tug(22); a.shake(0.8); await a.wait(0.3); a.shake(0); await a.wait(0.8); }
    await a.pose(2);
  } },
  { id: "letter", kind: "thing", async play(a) {
    a.move(a.side * 60, 0); a.hang("letter"); await a.wait(0.5); a.move(0, 0);
    a.say(["Bạn có thư", "Thư này\ngửi riêng bạn"], ["You’ve got mail", "This one is\njust for you"]);
    await a.wait(1.4); a.tug(); await a.pose();
  } },
  { id: "key", kind: "thing", async play(a) {
    a.hang("key"); a.lead((t, k) => [k[0] + Math.sin(t * 5) * 15, k[1] + 14]); await a.wait(0.7);
    a.say(["Chìa này\nmở cái gì ta?", "Nhặt được\nchìa khóa nè"], ["What does\nthis key open?", "Look, I found\na key"]);
    await a.wait(2.4); a.relax(); await a.pose();
  } },
  { id: "empty-cup", kind: "thing", async play(a) {
    a.hang("cup"); await a.wait(0.7); a.say(["Cạn ly rồi…", "Ly này rỗng\nlâu lắm rồi"], ["It’s empty…", "This cup has been\nempty for ages"]);
    for (let i = 0; i < 4; i++) { a.tug(i % 2 ? -20 : 20); await a.wait(0.4); }
    await a.pose(2.5);
  } },
  { id: "bell", kind: "thing", async play(a) {
    a.hang("bell"); await a.wait(0.6); a.say(["Leng keng!", "Reng reng!"], ["Ding dong!", "Ring ring!"]);
    for (let i = 0; i < 6; i++) { a.tug(i % 2 ? -24 : 24); a.turn(i % 2 ? -7 : 7); await a.wait(0.24); }
    a.turn(0); await a.wait(0.5); a.say(["Có ai\nở nhà không?"], ["Anybody\nhome?"]); await a.pose();
  } },
  { id: "open-sign", kind: "thing", async play(a) {
    a.hang("sign"); await a.wait(0.8); a.say(["Mời vào,\nmời vào", "Quán mở rồi nè"], ["Come in,\ncome in", "We’re open"]); a.tug(14); await a.pose(4);
  } },
  { id: "coin", kind: "thing", async play(a) {
    a.hang("coin"); await a.wait(0.7); a.say(["Sấp hay ngửa?", "Đoán đi:\nsấp hay ngửa"], ["Heads or tails?", "Call it:\nheads or tails"]);
    await a.wait(3); a.say(["Bấm vào\nmới biết"], ["Tap me\nto find out"]); await a.pose(2.5);
  } },
  { id: "red-button", kind: "thing", async play(a) {
    a.hang("button"); await a.wait(0.9); a.say(["Nói trước là\nđừng bấm nha", "Nút này…\nthôi kệ nó đi"], ["I’m telling you,\ndon’t press it", "That button…\njust ignore it"]);
    await a.shakeHead(); await a.pose(3.5);
  } },
  { id: "idea", kind: "thing", async play(a) {
    a.say(["Ờ…"], ["Hmm…"]); a.turn(12); await a.wait(1.1); a.hang("lamp"); a.turn(0); a.bounce();
    a.say(["À, nghĩ ra rồi!", "Tôi có\ný này hay lắm"], ["Aha, got it!", "I’ve had\na great idea"]); await a.pose(3.5);
  } },
  { id: "treasure-map", kind: "thing", async play(a) {
    a.hang("map"); await a.wait(0.8); a.say(["X nằm ngay\ndưới tay bạn", "Kho báu\nở gần lắm"], ["X marks the spot\nyou can tap", "The treasure\nis very close"]); a.tug(12); await a.pose(4);
  } },
  { id: "paper-plane", kind: "thing", async play(a) {
    a.move(a.side * 90, -6); a.hang("plane"); await a.wait(0.6);
    a.move(-a.side * 40, 4); a.turn(-a.side * 10); await a.wait(0.6); a.move(0, 0); a.turn(0);
    a.say(["Chuyến bay\ncòn một ghế", "Ai đi\nmáy bay không?"], ["One seat left\non this flight", "Anyone\nfor a flight?"]); await a.pose();
  } },

  /* ---- the balloon's own body ---- */
  { id: "deflate", kind: "body", async play(a) {
    a.shake(1.6); a.stretch(1.06); await a.wait(0.7); a.say(["Ơ…"], ["Uh-oh…"]); await a.wait(0.5); a.hush(); a.shake(0);
    await a.deflate(); a.say(["Hết hơi rồi,\nbơm giúp tôi", "Xẹp mất rồi…\nbơm với"], ["I’m flat.\nPump me up?", "All out of air…\na little help?"]); await a.wait(6.5);
  } },
  { id: "overblow", kind: "body", async play(a) {
    const steps: [number, string, string][] = [[1.1, "Hít vào…", "Deep breath…"], [1.22, "Nữa…", "More…"], [1.34, "Sắp nổ rồi!", "About to pop!"]];
    for (const [scale, vi, en] of steps) { a.size(scale); a.say([vi], [en]); a.shake(scale > 1.3 ? 1.6 : 0); await a.wait(0.8); }
    a.shake(0); a.size(1); a.fly("puff", { dx: 50, dy: 10, seconds: 0.8 }); a.bounce(); a.say(["Phù…\nhú hồn"], ["Phew…\nthat was close"]); await a.pose(3);
  } },
  { id: "hiccup", kind: "body", async play(a) {
    const hics: [string, string][] = [["Híc", "Hic"], ["Híc!", "Hic!"], ["Xin lỗi… híc", "Sorry… hic"]];
    for (const [vi, en] of hics) { a.say([vi], [en]); a.move(0, -10); a.stretch(1.14); await a.wait(0.16); a.move(0, 0); a.stretch(1); await a.wait(0.95); }
    a.say(["Cho xin\nmiếng nước", "Hù tôi đi\ncho hết nấc"], ["Some water,\nplease", "Scare me,\nit might stop"]); await a.pose();
  } },
  { id: "sneeze", kind: "body", async play(a) {
    a.say(["Ha…"], ["Ah…"]); a.size(1.08); await a.wait(0.7); a.say(["Ha… ha…"], ["Ah… ah…"]); a.size(1.17); a.turn(-12); await a.wait(0.8);
    a.say(["Hắt xì!"], ["Achoo!"]); a.size(0.92); a.turn(22); a.move(82, 0);
    for (let i = 0; i < 5; i++) a.fly("puff", { dx: -between(40, 110), dy: between(-22, 22), seconds: 0.6 });
    await a.wait(0.6); a.move(0, 0); a.turn(0); a.size(1); await a.wait(0.4); a.say(["Có ai nhắc\ntôi hả?"], ["Somebody talking\nabout me?"]); await a.pose(3);
  } },
  { id: "doze", kind: "body", async play(a) {
    a.turn(24); a.stretch(0.92); a.move(0, 8);
    for (let i = 0; i < 4; i++) { a.fly("zzz", { x: 22, y: -26, dx: 32, dy: -32, seconds: 1.5 }); await a.wait(0.6); }
    a.stretch(1); a.move(0, -8); a.turn(-6); a.bounce(); a.say(["Hả? Tới lượt\ntôi chưa?", "Tôi có\nngủ đâu"], ["Huh? Is it\nmy turn?", "I wasn’t\nasleep"]);
    await a.wait(0.3); a.move(0, 0); a.turn(0); await a.pose();
  } },
  { id: "somersault", kind: "body", async play(a) {
    a.move(-50 * a.side, 0); await a.wait(0.45); a.move(40 * a.side, -4); await a.somersault(); a.move(0, 0); a.bounce();
    a.say(["Mười điểm\nkhông?", "Xem nữa không?"], ["Ten out\nof ten?", "Want to see more?"]); await a.pose();
  } },
  { id: "dash", kind: "body", async play(a) {
    a.move(70 * a.side, 0); a.turn(14 * a.side); await a.wait(0.7); a.move(-96 * a.side, 0);
    a.fly("puff", { dx: 40 * a.side, dy: 6, seconds: 0.6 }); a.fly("puff", { dx: 64 * a.side, dy: -4, seconds: 0.8 }); await a.wait(0.5);
    a.turn(0); a.move(0, 0); a.say(["Nhanh không?", "Đố bạn\nbấm trúng tôi"], ["Fast, right?", "Bet you\ncan’t tap me"]); await a.pose();
  } },
  { id: "shiver", kind: "body", async play(a) {
    a.wear("scarf"); await a.wait(0.5); a.shake(1.4); a.say(["Lạnh quá…", "Ai cho ly gì\nnóng nóng đi"], ["So cold…", "Something warm,\nanyone?"]); await a.wait(2.6); a.shake(0); await a.pose(2);
  } },
  { id: "invisible", kind: "body", async play(a) {
    a.say(["Nhìn nè…"], ["Watch this…"]); await a.wait(0.8); a.fade(0.08); a.say(["Không thấy tôi\nphải không?"], ["You can’t\nsee me"]);
    a.string(30); a.lead((t, k) => [k[0] + Math.sin(t * 4) * 12, k[1] + 26]); await a.wait(2.4);
    a.relax(); a.fade(1); a.bounce(); a.say(["Tôi đây nè!"], ["Here I am!"]); await a.pose();
  } },
  { id: "plaster", kind: "body", async play(a) {
    a.say(["Ui!"], ["Ouch!"]); a.size(0.9);
    for (let i = 0; i < 4; i++) { a.fly("puff", { x: 24, y: -22, dx: 46, dy: -22, seconds: 0.6 }); await a.wait(0.18); }
    a.wear("plaster"); a.size(1); a.bounce(); a.say(["Dán lại là\nbay tiếp", "Chuyện nhỏ"], ["Patched up,\ngood to go", "No big deal"]); await a.pose();
  } },

  /* ---- dressing up ---- */
  { id: "party-hat", kind: "costume", async play(a) {
    a.wear("party"); a.bounce(); a.confetti(12); a.say(["Hôm nay\nngày gì ta?", "Tiệc thôi!"], ["What are we\ncelebrating?", "Party time!"]);
    for (const angle of [-8, 8, -8, 8, 0]) { a.turn(angle); await a.wait(0.35); }
    await a.pose();
  } },
  { id: "sunglasses", kind: "costume", async play(a) {
    a.wear("glasses"); await a.wait(0.7); a.turn(-10); a.say(["Ngầu chưa?", "Cứ tự nhiên\nnhư ở nhà"], ["Cool, right?", "Make yourself\nat home"]); a.fly("star", { x: 26, y: -24, dx: 12, dy: -18, seconds: 0.8 }); await a.pose(4);
  } },
  { id: "detective", kind: "costume", async play(a) {
    a.wear("detective"); a.say(["Đang tìm một\nngười tốt bụng"], ["Looking for\na kind soul"]); a.move(-56 * a.side, 0); await a.wait(1); a.move(56 * a.side, 0); await a.wait(1.2);
    a.move(0, 0); await a.wait(0.6); a.bounce(); a.say(["Là bạn rồi!", "Tìm ra rồi nè"], ["It’s you!", "Found one"]); await a.pose();
  } },
  { id: "superhero", kind: "costume", async play(a) {
    a.wear("cape"); a.move(-80 * a.side, 0); await a.wait(0.6); a.turn(18 * a.side); a.move(60 * a.side, -8); await a.wait(0.6);
    a.move(0, 0); a.turn(0); a.say(["Có ai cần\ngiải cứu ví?", "Siêu bóng\nđã tới"], ["Any wallets\nto rescue?", "Super Balloon\nis here"]); await a.pose();
  } },
  { id: "headphones", kind: "costume", async play(a) {
    a.wear("phones"); a.say(["Bài này\nhay nè", "Là lá la…"], ["I love\nthis song", "La la la…"]);
    for (let i = 0; i < 7; i++) { const s = i % 2 ? 1 : -1; a.turn(-12 * s); a.move(0, i % 2 ? 0 : -5); a.fly("note", { x: 30 * s, y: -20, dx: 20 * s, dy: -26, seconds: 1.1 }); await a.wait(0.4); }
    a.turn(0); await a.pose(2.5);
  } },
  { id: "crown", kind: "costume", async play(a) {
    a.wear("crown"); a.bounce(); a.fly("star", { dx: -40, dy: -26 }); a.fly("star", { dx: 40, dy: -26 });
    a.say(["Quỳ xuống…\nà thôi, bấm đi", "Trẫm cho phép\nbạn bấm"], ["Kneel… actually,\njust tap", "You may\ntap me"]);
    for (const angle of [-7, 0, -7, 0]) { a.turn(angle); await a.wait(0.5); }
    await a.pose();
  } },
  { id: "chef", kind: "costume", async play(a) {
    a.wear("chef"); a.hang("cup"); a.say(["Món hôm nay:\ncà phê", "Khách gọi\ngì nè?"], ["Today’s special:\ncoffee", "What can\nI get you?"]); await a.wait(0.8); a.tug(12); await a.pose(4);
  } },

  /* ---- a little scene ---- */
  { id: "rain", kind: "scene", async play(a) {
    a.fly("cloud", { y: -34, dx: 8, seconds: 3.4, linger: true }); a.say(["Ủa, mưa\nmỗi mình tôi?"], ["Is it only\nraining on me?"]);
    for (let i = 0; i < 16; i++) { a.fly("drop", { x: between(-24, 24), y: -20, dy: 52, seconds: 0.5 }); await a.wait(0.16); }
    a.say(["Nắng rồi!", "Ướt hết trơn"], ["Sun’s out!", "Soaked through"]); a.shake(1.4); await a.wait(0.5); a.shake(0); await a.pose(2.5);
  } },
  { id: "magic", kind: "scene", async play(a) {
    a.wear("tophat"); a.say(["Nhìn kỹ nha…"], ["Watch closely…"]); await a.wait(1.2); a.cloudOfDust(); a.fade(0); a.hush(); await a.wait(0.35);
    a.reappear(a.side * 80); await a.wait(0.6); a.cloudOfDust(); a.fade(1); a.bounce(); a.say(["Ta da!", "Bí mật\nnhà nghề"], ["Ta-da!", "Trade\nsecret"]); await a.pose();
  } },
  { id: "family", kind: "scene", async play(a) {
    a.bounce(); for (const x of [-52, -18, 48]) { a.fly("mini", { x: x / 2, y: 10, dx: x, dy: -10, seconds: 3.2, linger: true }); await a.wait(0.2); }
    a.say(["Cả nhà tôi đó", "Mấy đứa,\nchào khách đi"], ["That’s my family", "Kids,\nsay hello"]);
    for (const angle of [-7, 7, -7, 0]) { a.turn(angle); await a.wait(0.5); }
    await a.pose(2.5);
  } },
  { id: "soap", kind: "scene", async play(a) {
    a.say(["Phù phù…", "Bắt được\ncái nào không?"], ["Whoosh…", "Can you\ncatch one?"]);
    for (let i = 0; i < 9; i++) { a.size(i % 2 ? 1 : 1.05); a.fly("soap", { x: 22, dx: between(30, 90), dy: between(-34, 6), seconds: 1.7 }); await a.wait(0.28); }
    a.size(1); await a.pose(2);
  } },
  { id: "countdown", kind: "scene", async play(a) {
    for (const n of ["3…", "2…", "1…"]) { a.say([n], [n]); a.size(1.12); await a.wait(0.18); a.size(1); await a.wait(0.65); }
    a.say(["…"], ["…"]); await a.wait(1); a.say(["Bạn phải\nbấm mới nổ", "Đùa thôi,\nbấm đi"], ["It only pops\nif you tap", "Just kidding,\ntap me"]); a.bounce(); await a.pose();
  } },
  { id: "whisper", kind: "scene", async play(a) {
    a.move(-26, 0); a.turn(-15); a.size(1.06); a.say(["Suỵt…"], ["Shh…"]); await a.wait(1.3);
    a.say(["Trong này\ncó bí mật", "Nói nhỏ nè:\nbấm vào tôi"], ["There’s a secret\nin here", "Between us:\ntap me"]); await a.wait(2.4); a.turn(0); a.move(0, 0); a.size(1); await a.pose(2);
  } },
];
