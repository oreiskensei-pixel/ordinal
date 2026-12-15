"use strict";

/* ---------- helpers ---------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const mem = {};
let P = "ord."; // becomes "ord.<user id>." once signed in, so two accounts on one phone never see each other's journal
const store = {
  get(k, d) { if (k in mem) return mem[k]; try { const v = localStorage.getItem(P + k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { mem[k] = v; try { localStorage.setItem(P + k, JSON.stringify(v)); } catch { /* storage unavailable, memory copy is used */ } },
  clear() { Object.keys(mem).forEach(k => delete mem[k]); try { Object.keys(localStorage).filter(k => k.startsWith(P)).forEach(k => localStorage.removeItem(k)); } catch { /* ignore */ } }
};
const DAY = 86400000;
const startOfDay = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const parseIso = s => new Date(s + "T00:00:00");
const fmtDate = d => new Date(d).toLocaleDateString("en-SG", { day: "numeric", month: "short", year: "numeric" });
const fmtShort = d => new Date(d).toLocaleDateString("en-SG", { day: "numeric", month: "short" });
const isoDay = d => { const x = new Date(d); return x.getFullYear() + "-" + String(x.getMonth() + 1).padStart(2, "0") + "-" + String(x.getDate()).padStart(2, "0"); };
const addDays = (d, n) => { const x = startOfDay(d); x.setDate(x.getDate() + n); return x; };
const daysBetween = (a, b) => Math.round((startOfDay(b) - startOfDay(a)) / DAY);
const avg = a => a.reduce((s, x) => s + x, 0) / (a.length || 1);
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function toast(msg) { const t = document.createElement("div"); t.className = "toast"; t.textContent = msg; t.setAttribute("role", "status"); document.body.appendChild(t); setTimeout(() => t.remove(), 2700); }

const ICONS = {
  journal: '<path d="M6 3h11a2 2 0 0 1 2 2v15H8a2 2 0 0 1-2-2V3Z"/><path d="M6 18a2 2 0 0 1 2-2h11M10 8h6"/>',
  companion: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12Z"/>',
  vent: '<path d="M3 8h11a3 3 0 1 0-3-3M3 16h14a3 3 0 1 1-3 3M3 12h8"/>',
  insights: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  timeline: '<rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  settings: '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
  send: '<path d="M4 12 20 4l-4 16-4-6-8-2Z"/>',
  stop: '<rect x="7" y="7" width="10" height="10" rx="2"/>',
  left: '<path d="m15 5-7 7 7 7"/>', right: '<path d="m9 5 7 7-7 7"/>', plus: '<path d="M12 5v14M5 12h14"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>'
};
const icon = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n]}</svg>`;

/* ---------- settings ---------- */
const SET_DEFAULT = { name: "", theme: "light", text: "medium", checkin: true, brief: false, sources: true, motion: true, lang: "en-SG" };
const getSet = () => ({ ...SET_DEFAULT, ...store.get("settings", {}) });
function applySettings() {
  const s = getSet(), root = document.documentElement;
  root.dataset.theme = s.theme;
  root.style.fontSize = { small: "15px", medium: "16px", large: "18px" }[s.text];
  root.classList.toggle("calm", !s.motion);
  const av = $("#avatar"); if (av) av.innerHTML = s.name ? `<b>${esc(s.name.trim()[0] || "").toUpperCase()}</b>` : icon("user");
  const rs = $("#railSet"); if (rs) rs.innerHTML = icon("settings") + "<span>Settings</span>";
}

/* ---------- sample data ---------- */
const NAV = [["journal", "Journal"], ["insights", "Insights"], ["timeline", "Timeline"]];
const MOODS = [["Rough", 1], ["Low", 2], ["Okay", 3], ["Good", 4], ["Great", 5]];
const STRESS = ["Calm", "A little tense", "Stressed", "Very stressed", "Overwhelmed"];
const ENERGY = ["Drained", "Low", "Steady", "Good", "Strong"];

const SEED_ENTRIES = () => {
  const t = startOfDay(new Date()), h = n => n * 3600e3;
  return [
    { id: 1, ts: addDays(t, -1).getTime() + h(21), type: "written", tags: ["sleep", "duty"], text: "Back from guard duty. Only got four hours between shifts and I am dragging through the whole training day. Told myself it is only temporary but it keeps stacking up." },
    { id: 2, ts: addDays(t, -2).getTime() + h(19), type: "voice", tags: ["commander", "pressure"], text: "My sergeant called me out in front of the platoon for a small mistake with my kit. I know he has to be strict, but I felt embarrassed and kept replaying it all evening." },
    { id: 3, ts: addDays(t, -4).getTime() + h(22), type: "chat", tags: ["family"], text: "Me: I missed my cousin's wedding because of the exercise.\nCompanion: That is a real cost of service, and it is fair to feel it. Let's look at your bookout options for the coming weeks." },
    { id: 4, ts: addDays(t, -6).getTime() + h(20), type: "written", tags: ["fitness", "ippt"], text: "IPPT retest coming up. Shin is still a bit sore from the route march, worried I will not hit silver. Should I tell the medic before the test?" },
    { id: 5, ts: addDays(t, -9).getTime() + h(18), type: "written", tags: ["buddy", "good"], text: "Good day. Section did well in the live-firing prep and my buddy shared his rations when mine ran out. Feeling like part of the team." },
    { id: 6, ts: addDays(t, -13).getTime() + h(23), type: "voice", tags: ["stress", "sleep"], text: "Cannot switch off at night. Thinking about the next field camp and my results from the course. Heart racing a bit when I lie down." },
    { id: 7, ts: addDays(t, -3).getTime() + h(23), type: "vent", tags: [], text: "I am just tired of being told what to do every hour of the day. I know it is only two years but some weeks it feels like nobody asks how I am actually doing. I do not want to complain to my buddies because they are in the same boat." },
    { id: 8, ts: addDays(t, -10).getTime() + h(22), type: "vent", tags: [], text: "Bad night. Could not sleep after the shouting at the range. I keep thinking I am not good enough for this vocation." }
  ];
};
const getEntries = () => { let e = store.get("entries"); if (!e) { e = ORD_DEMO ? SEED_ENTRIES() : []; store.set("entries", e); } return e; };

const SAMPLE = (() => {
  const r = rng(11), n = 35, mood = [], stress = [], energy = [];
  for (let i = 0; i < n; i++) {
    const wave = Math.sin(i / 3.2), drift = i / n;
    mood.push(Math.max(1, Math.min(5, 3 + wave * .9 + drift * .5 + (r() - .5) * .8)));
    stress.push(Math.max(1, Math.min(10, 6 - wave * 1.6 - drift * 1.2 + (r() - .5) * 1.6)));
    energy.push(Math.max(1, Math.min(10, 5 + wave * 1.8 + drift * 1.1 + (r() - .5) * 1.6)));
  }
  return { mood, stress, energy };
})();
function getSeries() {
  const blank = () => Array(35).fill(null); // real accounts: days without a check-in stay empty
  const logs = store.get("logs", {}), out = ORD_DEMO ? { mood: SAMPLE.mood.slice(), stress: SAMPLE.stress.slice(), energy: SAMPLE.energy.slice() } : { mood: blank(), stress: blank(), energy: blank() };
  for (let i = 0; i < 35; i++) {
    const l = logs[isoDay(addDays(new Date(), i - 34))]; if (!l) continue;
    if (l.mood) out.mood[i] = l.mood; if (l.stress) out.stress[i] = l.stress * 2; if (l.energy) out.energy[i] = l.energy * 2;
  }
  return out;
}
const FACTORS = [["Sleep and duty roster", 78], ["Training load", 64], ["Commanders and expectations", 52], ["Time away from family", 41], ["Fitness and IPPT", 33], ["Finances", 14]];
const FACTOR_MAP = { "Duty or training": "Training load", "Commanders": "Commanders and expectations", "Family and home": "Time away from family", "Sleep": "Sleep and duty roster", "Fitness": "Fitness and IPPT" };

const SOURCES = {
  rest: "Sample: SAF rest and fatigue guidance", chain: "Sample: Chain of command and feedback channels",
  mh: "Sample: MINDEF mental well-being resources", med: "Sample: Reporting sick and medical status", leave: "Sample: Bookout and leave policy"
};

/* ---------- companion engine (scripted: runs on the phone, no AI service, nothing is sent anywhere) ---------- */
const WA_NUM = "6587090679", WA_SHOW = "8709 0679"; // referral contact, WhatsApp
const OFFTOPIC = /\b(recipe|bitcoin|crypto|football|premier league|movie|homework|stock|stocks|holiday plan|game cheats?)\b/i;
const CRISIS = /(suicid|kill myself|end it all|end my life|hurt myself|self.?harm|want to die|better off dead|no reason to live|don'?t want to (be here|live))/i;
const NUMW = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, a: 1, an: 1, few: 3, several: 3 };
const num = s => NUMW[s] ?? parseFloat(s);
const TOPICS = [ // first match leads the reply; later matches are mentioned
  ["abuse", "how you are being treated", /(hit me|hits me|punch|slap|kick(ed)? me|beat me|touch(ed|es)? me|harass|threaten|ragg|bull(y|ied|ying)|humiliat|picked on|targeted)/],
  ["help", "talking to someone", /(talk to someone|someone to talk|who can i talk|need help|need someone|counsell?or|psycholog|therapist)/],
  ["panic", "panic", /(panic attack|can'?t breathe|heart (racing|pounding)|chest (tight|pain)|hyperventilat)/],
  ["sleep", "sleep", /(sleep|tired|fatigue|exhaust|insomnia|switch off|nightmare|guard duty|no rest|knock(ed)? out)/],
  ["leader", "your commanders", /(sergeant|commander|\bsir\b|\bencik\b|scold|shout|called me out|embarrass|unfair|tekan|punish|extra duty|confined)/],
  ["injury", "injury and fitness", /(ippt|injur|shin|knee|ankle|back pain|sore|pain|medic|\bmo\b|fitness|route march|push.?ups?|sit.?ups?|excuse|light duty)/],
  ["money", "money", /(money|allowance|debt|loan|bills?|afford|financ|broke|pay ?day)/],
  ["family", "family and home", /(family|wedding|funeral|book ?out|girlfriend|boyfriend|break ?up|broke up|parents|\bmum\b|\bmom\b|\bdad\b|grand(ma|pa|mother|father)|miss home|homesick|\bleave\b)/],
  ["peers", "your section mates", /(lonely|alone|no friends|don'?t fit|left out|bunk ?mates?|section mates|nobody talks|outsider)/],
  ["low", "low mood", /(\bsad\b|depress|hopeless|empty|numb|not good enough|worthless|useless|failure|\bcry|crying|give up)/],
  ["stress", "stress", /(stress|anxious|anxiety|worried|worry|overwhelm|cannot cope|can'?t cope|pressure|nervous)/],
  ["ord", "your ORD countdown", /(\bord\b|countdown|bored|pointless|waste of time|motivat|how long more|days left)/]
];
function companionContext() { // everything here comes from this phone
  const s = getSet(), p = prof(), logs = store.get("logs", {}), o = ordInfo();
  const wk = (from, n) => Array.from({ length: n }, (_, i) => logs[isoDay(addDays(new Date(), -from - i))]).filter(Boolean);
  const mean = (a, k) => { const v = a.map(l => l[k]).filter(Boolean); return v.length ? avg(v) : null; };
  const w = wk(0, 7), pw = wk(7, 7), fac = {};
  w.forEach(l => { if (l.mood && l.mood <= 2 && l.factor && l.factor !== "Something else") fac[l.factor] = (fac[l.factor] || 0) + 1; });
  return {
    name: s.name.trim().split(" ")[0], section: p?.section || "", platoon: p ? (p.platoon === "Taskforce" ? "Taskforce" : "Platoon " + p.platoon) : "",
    n: w.length, mood: mean(w, "mood"), moodPrev: mean(pw, "mood"), stress: mean(w, "stress"), energy: mean(w, "energy"),
    rough: w.filter(l => l.mood && l.mood <= 2).length, factor: Object.entries(fac).sort((a, b) => b[1] - a[1])[0]?.[0] || null,
    left: o.left, done: o.done, pct: Math.round(o.pct * 100)
  };
}
function mockReply(text) {
  const t = text.toLowerCase(), c = companionContext();
  const hi = c.name ? c.name + ", " : "", cap = s => s[0].toUpperCase() + s.slice(1);
  const hrs = /(\d+(?:\.\d+)?|one|two|three|four|five|six)\s*(?:hours?|hrs?|h)\b/.exec(t), slept = hrs ? num(hrs[1]) : null;
  const dur = /(\d+|a|an|few|several|two|three|four|five|six|seven|eight)\s*(days?|weeks?|months?)/.exec(t), weeks = dur ? num(dur[1]) * (dur[2][0] === "w" ? 1 : dur[2][0] === "m" ? 4 : 1 / 7) : null;
  const where = c.section ? `in ${c.section} (${c.platoon})` : c.platoon ? `in ${c.platoon}` : "in your section";
  const persistent = c.rough >= 3 || (c.stress >= 4 && c.n >= 3) || (weeks != null && weeks >= 2);
  const referral = why => `${why} message ${WA_SHOW} on WhatsApp. You can tap the button below. It is a real person, and you can say as much or as little as you want.`;
  const trend = () => {
    if (!c.n) return "";
    if (c.rough >= 3) return `Your check-ins show ${c.rough} rough days out of the last ${c.n}${c.factor ? `, and "${c.factor}" is what weighed on you most` : ""}. That is a pattern, not a one-off.`;
    if (c.mood && c.moodPrev && c.mood < c.moodPrev - .5) return `Your mood check-ins have dipped this week, from ${c.moodPrev.toFixed(1)} to ${c.mood.toFixed(1)} out of 5.`;
    if (c.stress && c.stress >= 4) return `Your stress check-ins have averaged ${c.stress.toFixed(1)} out of 5 this week, which is high.`;
    if (c.mood && c.mood >= 3.5) return `Your check-ins this week have mostly been steady (mood ${c.mood.toFixed(1)} out of 5), so it makes sense that this one stands out.`;
    return "";
  };
  const past = getEntries().filter(e => e.type === "chat" && e.reply).map(e => e.text.toLowerCase());
  const hits = TOPICS.filter(([, , re]) => re.test(t)), main = hits[0];
  const also = hits.slice(1).filter(h => !(main[0] === "abuse" && h[0] === "leader")).slice(0, 2).map(h => h[1]); // abuse already covers the commander
  const repeat = main ? past.filter(p => main[2].test(p)).length : 0;
  const tail = [];
  if (repeat >= 2) tail.push(`This is the ${repeat + 1}${repeat + 1 === 3 ? "rd" : "th"} time ${main[1]} has come up here. When something keeps coming back, it is worth talking it through with someone.`);
  if (also.length) tail.push(`You also mentioned ${also.join(" and ")}. Ask me about ${also.length > 1 ? "those" : "that"} next when you are ready.`);
  const out = (parts, sources, refer) => {
    const why = refer === true ? "If you want to talk this through," : refer;
    const r = { text: [...parts, ...tail].filter(Boolean).join("\n\n"), sources };
    if (refer) { r.text += "\n\n" + referral(why); r.contact = true; }
    return r;
  };

  if (CRISIS.test(t)) return {
    text: `${hi}thank you for telling me. What you wrote matters, and you do not have to carry it alone or wait until it gets worse.\n\nIf you might act on these thoughts or are in danger right now, call 995, or tell the nearest person in camp (your buddy, the duty commander or the medical centre) straight away. The Samaritans of Singapore are also there 24 hours a day on 1767.\n\nPlease also message ${WA_SHOW} on WhatsApp now. You can tap the button below. You do not need the right words. "I need to talk" is enough.`,
    sources: ["mh"], contact: true
  };
  if (OFFTOPIC.test(t)) return { text: `That sits outside what I am set up for${c.name ? ", " + c.name : ""}. I cover National Service matters: sleep and duty, your commanders, fitness and injuries, family and bookout, stress and mood, and the support available to you.\n\nTell me what is going on in camp and I will help from there.`, sources: [] };

  switch (main?.[0]) {
  case "abuse": return out([
    `${hi}what you are describing should not be happening. Firm correction is part of training. Being hit, threatened, touched or picked on is not, whoever it comes from.`,
    "What helps right now:\n1. Write down what happened, when, where and who saw it, while it is fresh. Keep it on this phone.\n2. Stay near your buddy, and avoid being alone with the person involved where you can.\n3. You can report it without being penalised for raising a genuine concern.",
    trend()], ["chain", "mh"], "This needs a person, not just an app. Please");
  case "help": return out([
    `${hi}asking for someone to talk to is the right move, and it is a strong one.`,
    trend() || "You do not need a crisis to reach out. Feeling stuck, tired of coping alone, or just wanting a second opinion are all good reasons."],
    ["mh"], "To talk to someone,");
  case "panic": return out([
    `${hi}a racing heart, tight chest or trouble breathing is frightening, especially in the middle of training. A panic attack peaks within about ten minutes and then passes, even though it feels like it will not.`,
    "When it hits:\n1. Box breathing: in for 4, hold for 4, out for 4, hold for 4. Repeat four times.\n2. Ground yourself: name 5 things you can see, 4 you can touch, 3 you can hear.\n3. If you have chest pain, are not sure it is panic, or it happens during exertion, report to the medic. Chest pain always gets checked.",
    trend()], ["mh", "med"], persistent || repeat >= 1 ? "Panic that keeps coming back is very treatable with support. To get that started," : true);
  case "sleep": {
    const short = slept != null && slept < 6;
    return out([
      `${hi}${slept != null ? `${slept} hour${slept === 1 ? "" : "s"} ${short ? "is well short of" : "is close to"} the 7 to 8 hours your body needs to recover from training` : "running on too little sleep wears down both your mood and your reactions"}${/guard duty/.test(t) ? ", and guard duty rosters make it hard to catch up" : ""}. This is a normal response to a heavy schedule, not a weakness.`,
      trend(),
      `What helps:\n1. Use every authorised rest period, even 20 minutes. Short naps of 20 minutes or less refresh you without leaving you groggy.\n2. ${/switch off|thinking|mind|worr/.test(t) ? "Before lights out, write the thoughts going round your head on your phone, with one next step for each. It tells your brain it can let go." : "Stop caffeine about six hours before you plan to sleep."}\n3. If you are not asleep after about 20 minutes, sit up quietly and breathe slowly (in 4, out 6) instead of lying there checking the time.`,
      `Safety first: if you catch yourself nodding off during weapon handling, driving or live firing, tell your section commander immediately. That is a safety issue, not complaining.${short ? " If you are under 5 hours for three nights running, raise it with your commander or the medical officer." : ""}`],
      ["rest", "chain"], persistent || (slept != null && slept < 4) ? "Sleep this short for this long needs a proper look. If you want help raising it," : false);
  }
  case "leader": {
    const crossed = /(swear|vulgar|insult|call(ed)? me (stupid|useless|names)|threat|punish|extra duty|confined|personal)/.test(t);
    return out([
      `${hi}${/called me out|in front|embarrass/.test(t) ? "being corrected in front of everyone stings, and replaying it afterwards is very common" : "friction with a commander can make every day feel heavier"}. Strict standards are part of training. ${crossed ? "But insults, threats, or punishments outside the rules cross a line." : "Correction about your work is normal. Insults, threats, or punishments outside the rules are not."}`,
      trend(),
      `What helps:\n1. Separate the message from the delivery. Is there one thing about the drill or kit you can fix? Fixing it is the fastest way to change how they see you.\n2. If you want to clear the air, ask for two minutes after parade: "Sir, I want to get this right. What should I do differently?" It shows initiative, not weakness.\n3. Write down what was said and when, in case you need it later.`,
      `If it has crossed a line, you can raise it with your platoon commander or through the unit's feedback channels without being penalised for doing so in good faith.`],
      ["chain", "mh"], crossed || persistent ? "If this keeps happening or crossed a line, do not handle it alone. Please" : false);
  }
  case "injury": {
    if (!/(injur|shin|knee|ankle|pain|sore|swell|hurt|medic|\bmo\b|excuse|light duty|sprain)/.test(t)) return out([ // fitness or IPPT with no injury
      `${hi}${/stress|worr|nervous|scared|afraid|fail/.test(t) ? "nerves before IPPT are normal, and most of the result is decided by the weeks before, not the day itself" : "IPPT and fitness are very trainable in a few weeks if you train little and often"}.`,
      "A simple plan for the next few weeks:\n1. 2.4 km: two interval sessions a week (for example 6 x 400 m at a pace faster than your target, with 90 seconds of walking between) and one easy 3 to 4 km run.\n2. Push-ups and sit-ups: short sets through the day (for example 5 sets at about two-thirds of your maximum) instead of one big session. Practise the exact test form, since reps that do not count waste energy.\n3. The two days before: easy movement only, sleep well, eat normally. Nothing new on test day.",
      trend()], ["med"], persistent ? true : false);
    const acute = /(swell|sharp|can'?t (walk|stand|bend|put weight)|limp|pop(ped)?|numb|tingl)/.test(t), ippt = /(ippt|push.?ups?|sit.?ups?|2\.4|run)/.test(t);
    return out([
      `${hi}${acute ? "sharp pain, swelling, numbness or not being able to put weight on it are signs to get checked now, not to train through" : "pushing through pain can turn a small strain into weeks out of training"}${/shin/.test(t) ? ". Shin pain that gets worse with each march or run is often shin splints or a stress injury, and both need rest to heal" : ""}.`,
      `What to do:\n1. Report sick at the next sick parade and describe exactly where it hurts, since when, and what makes it worse. Reporting sick for a real problem is the correct procedure, not skiving.\n2. Until you are seen: rest it, ice it for 15 minutes a few times a day, and do not run on it.${ippt ? "\n3. For IPPT, one rested and recovered attempt beats a retest on an injury. Once you are cleared: two interval runs a week (for example 6 x 400 m), and push-ups and sit-ups in short sets through the day rather than one big session." : ""}`,
      trend()], ["med"], persistent ? "If this is getting you down as well," : false);
  }
  case "money": return out([
    `${hi}money worries follow you into camp and make everything else harder to focus on. You are not the only one in ${where.replace(/^in /, "")} dealing with this.`,
    "What helps:\n1. List what comes in (your allowance and anything else) and what must go out each month. Seeing the actual gap is the first step.\n2. If there is a debt, call the lender before you miss a payment. Most will agree a plan when you ask early.\n3. Your unit can point you to financial assistance schemes for servicemen and their families.",
    trend()], ["mh"], "Financial help usually needs a person to point you the right way. For that,");
  case "family": {
    const breakup = /(break ?up|broke up|girlfriend|boyfriend)/.test(t), loss = /(funeral|passed away|died|sick|hospital)/.test(t);
    return out([
      `${hi}${loss ? "being away when someone at home is ill or has passed away is one of the hardest parts of service. Please be gentle with yourself" : breakup ? "relationships are hard to hold together when you only see each other at bookout, and it hurts either way" : "missing time with family is one of the most common costs of service, and it is fair to feel it"}.`,
      trend(),
      `What helps:\n1. ${loss ? "Tell your commander today. Compassionate leave exists for exactly this, and they would rather know." : "Pick the dates that matter most in the next two months and ask your commander early. Leave is easier to arrange with notice."}\n2. ${breakup ? "Give it a few days before any big conversation over text. Talk to a buddy you trust tonight." : "Set a regular time to call home, even five minutes. Something to look forward to makes the week feel shorter."}\n3. ${c.done < 70 ? "The first weeks away are usually the hardest. It tends to ease after BMT as routines settle." : `You are ${c.pct}% of the way through service. ${c.left} days to go.`}`],
      ["leave", "mh"], loss || persistent ? (loss ? "If you want support while you deal with this," : true) : false);
  }
  case "peers": return out([
    `${hi}feeling on the outside of the group ${where} is lonely, especially when you live, eat and train together all day.`,
    trend(),
    "What helps:\n1. Pick one person, not the whole group. Offer help with something small: kit, area cleaning, a run partner. Friendships in camp usually start from shared work.\n2. Use downtime together: meals, the canteen, the walk to training. Short, regular moments matter more than big ones.\n3. If you are being deliberately left out or picked on, that is different. Tell me more and we can look at it properly."],
    ["mh"], persistent ? true : false);
  case "low": return out([
    `${hi}${/not good enough|useless|failure|worthless/.test(t) ? "that voice saying you are not good enough is loud, but it is not a fair judge. Training is built to stretch everyone, and struggling is part of it, not proof you do not belong" : "feeling low, flat or like giving up is heavy to carry, especially while you still have to show up every day"}.`,
    trend(),
    "What helps:\n1. Do one small thing today that has nothing to do with training: a call, a song, ten minutes outside.\n2. Tell one person you trust how you are actually doing. You do not need to explain everything.\n3. Keep doing the daily check-in. It shows whether this is a bad week or something that needs more support."],
    ["mh"], persistent || (weeks != null && weeks >= 2) ? "When low mood lasts two weeks or more, it is worth talking to someone. Please" : true);
  case "stress": return out([
    `${hi}${/exam|test|course|assessment|ippt/.test(t) ? "pressure before an assessment is normal. A bit of it sharpens you; too much makes it hard to think" : "what you describe sounds like stress that has been building up rather than one single thing"}.`,
    trend(),
    "What helps:\n1. Split it in two: what you can act on this week, and what you cannot control. Pick one item from the first list and do it today.\n2. When it spikes, breathe out longer than you breathe in (in for 4, out for 6) for one minute. It slows your heart rate.\n3. Tell your buddy. Saying it out loud usually makes it smaller."],
    ["mh", "chain"], persistent ? "Your check-ins suggest this has been going on a while. If you want to talk it through," : false);
  case "ord": return out([
    `${hi}you are ${c.pct}% of the way through, with ${c.left} days to ORD${c.left <= 100 ? ". You are in the final 100 days" : ""}. ${/bored|pointless|waste|motivat/.test(t) ? "Feeling flat or that it is pointless is common in the middle stretch, when the novelty is gone and the end still feels far." : ""}`,
    "What helps:\n1. Set a goal that is yours, not the army's: a better 2.4 km time, saving a set amount, a course or skill for after ORD.\n2. Break the time into chunks: the next bookout, the next exercise, the next month.\n3. Add your own milestones in Timeline so you can see progress, not just a countdown.",
    trend()], ["leave"], persistent ? true : false);
  default: return out([
    `${hi}thanks for sharing that.${trend() ? " " + trend() : ""}`,
    "Tell me a little more so I can be specific: what happened, how long it has been going on, and how it is affecting you (sleep, mood, training). I can help with sleep and duty, your commanders, fitness and injuries, family and bookout, money, stress and low mood."],
    [], persistent ? true : false);
  }
}
function ventOverview(text) {
  const all = text.toLowerCase(), themes = [];
  if (CRISIS.test(all)) return `What stands out\nYou wrote about not wanting to be here or hurting yourself. That matters.\n\nPlease reach out now\n1. If you are in danger, call 995 or tell the nearest person in camp.\n2. Samaritans of Singapore: 1767, any time.\n3. Message ${WA_SHOW} on WhatsApp. "I need to talk" is enough.`;
  if (/(sleep|tired|fatigue|night)/.test(all)) themes.push("sleep and fatigue");
  if (/(sergeant|commander|sir\b|shout|told what to do)/.test(all)) themes.push("leadership and control");
  if (/(family|home|miss)/.test(all)) themes.push("time away from family");
  if (/(stress|worried|anxious|pressure|overwhelm|not good enough)/.test(all)) themes.push("self-doubt and stress");
  if (!themes.length) themes.push("general frustration");
  return `What stands out\nMain themes: ${themes.join(", ")}.\nTone: strained but coping. Nothing here suggests immediate risk.\n\nSuggested next steps\n1. Pick the single biggest theme and raise it with someone you trust this week.\n2. Log your mood tonight so the trend is visible.\n3. If it keeps coming back, message ${WA_SHOW} on WhatsApp to talk it through.`;
}
const waLink = () => `https://wa.me/${WA_NUM}?text=${encodeURIComponent("Hi, I'm using Ordinal and would like to talk.")}`;

/* ---------- state ---------- */
const newW = () => ({ step: 0, answers: {}, notes: [], done: false });
const GREETING_MSG = "Hello. I am here for anything about your National Service: how you are holding up, what is weighing on you, and what support exists. Ask me anything.";
const state = {
  seen: new Set(), w: newW(), chat: [{ who: "ai", text: GREETING_MSG }], jFilter: "all", mode: "note", fresh: new Set(),
  metric: "mood", range: 30
};
const needsCheckin = () => getSet().checkin && !store.get("checkin:" + isoDay(new Date()));
const greeting = () => { const h = new Date().getHours(), n = getSet().name.trim(); return (h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening") + (n ? ", " + esc(n) : ""); };

/* ---------- voice input ---------- */
const mic = { rec: null, on: false, stopping: false, fatal: false, btn: null, target: null, lang: null, run: 0, starts: [] };
const dictTip = () => /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent || "")
  ? "You can still dictate with your device's microphone key on the keyboard."
  : "You can still dictate: press the Windows key + H, or use the microphone key on your phone keyboard.";
function micBlockedByPage() {
  try { const p = document.permissionsPolicy || document.featurePolicy; return !!(p && p.allowsFeature && !p.allowsFeature("microphone")); } catch { return false; }
}
function micFallback(reason, target) { toast(reason + " " + dictTip()); try { (target || mic.target).focus(); } catch { /* ignore */ } }
function micReset() {
  if (mic.btn) { mic.btn.classList.remove("rec"); mic.btn.innerHTML = icon("mic"); mic.btn.setAttribute("aria-label", "Start voice input"); }
  if (mic.target && mic.target.id === "jText" && MODES[state.mode]) mic.target.placeholder = MODES[state.mode].ph;
  mic.on = false; mic.stopping = false; mic.rec = null; mic.run++;
}
function micStop() { if (!mic.on) return; if (mic.rec) { mic.stopping = true; try { mic.rec.stop(); } catch { micReset(); } } else micReset(); }
async function micToggle(btn, target) {
  if (mic.on) { micStop(); return; }
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  mic.btn = btn; mic.target = target;
  if (!SR) { micFallback("Voice input is not supported in this browser. Try Chrome or Edge.", target); return; }
  if (micBlockedByPage()) { micFallback("This page is embedded in a preview that blocks the microphone, so voice only works in the full app.", target); return; }
  if (!window.isSecureContext) { micFallback("Voice input needs a secure page (https or localhost).", target); return; }
  mic.fatal = false; mic.stopping = false; mic.on = true; mic.lang = null; mic.starts = []; const run = ++mic.run;
  btn.classList.add("rec"); btn.innerHTML = icon("stop"); btn.setAttribute("aria-label", "Stop voice input");
  target.placeholder = "Listening. Speak now.";
  // Ask for the microphone up front so the browser prompt always appears and problems are reported clearly.
  try {
    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) { const st = await navigator.mediaDevices.getUserMedia({ audio: true }); st.getTracks().forEach(t => t.stop()); }
  } catch (err) {
    if (run !== mic.run) return; micReset();
    const missing = err && (err.name === "NotFoundError" || err.name === "OverconstrainedError");
    micFallback(missing ? "No microphone was found on this device." : "Microphone access is blocked. Click the lock icon in the address bar, allow the microphone, then try again.", target); return;
  }
  if (run !== mic.run || !mic.on) return;
  const begin = () => {
    const now = Date.now(); mic.starts = mic.starts.filter(t => now - t < 4000); mic.starts.push(now);
    if (mic.starts.length > 5) { micReset(); micFallback("Voice input keeps stopping.", target); return; }
    const rec = new SR(); rec.lang = mic.lang || getSet().lang; rec.continuous = true; rec.interimResults = true;
    const base = target.value && !/\s$/.test(target.value) ? target.value + " " : target.value;
    rec.onresult = e => {
      let fin = "", tmp = "";
      for (let i = 0; i < e.results.length; i++) { const r = e.results[i]; if (r.isFinal) fin += r[0].transcript; else tmp += r[0].transcript; }
      target.value = base + fin + tmp; target.dispatchEvent(new Event("input", { bubbles: true }));
    };
    rec.onerror = e => {
      const code = e.error;
      if (code === "no-speech" || code === "aborted") return;
      if (code === "language-not-supported" && rec.lang !== "en-US") { mic.lang = "en-US"; return; }
      mic.fatal = true;
      micFallback(code === "not-allowed" || code === "service-not-allowed" ? "The microphone is blocked here. Allow it from the lock icon in the address bar."
        : code === "audio-capture" ? "No microphone was found on this device."
        : code === "network" ? "Voice input could not reach the speech service. Check your connection, or try Chrome or Edge, since some browsers block it."
        : "Voice input stopped unexpectedly.", target);
    };
    rec.onend = () => { if (run === mic.run && mic.on && !mic.stopping && !mic.fatal) { begin(); } else if (run === mic.run) micReset(); };
    mic.rec = rec;
    try { rec.start(); } catch { mic.fatal = true; micReset(); micFallback("Could not start the microphone.", target); }
  };
  begin();
}

/* ---------- shell ---------- */
function buildNav() {
  const mk = NAV.map(([id, label]) => `<button data-go="${id}">${icon(id)}<span>${label}</span></button>`).join("");
  $("#railNav").innerHTML = mk; $("#tabNav").innerHTML = mk;
  $("#sliver").innerHTML = NAV.map(([id, label]) => `<button data-sliver="${id}">${label}</button>`).join("");
  document.addEventListener("click", e => {
    const g = e.target.closest("[data-go]"); if (g) { location.hash = g.dataset.go; return; }
    const s = e.target.closest("[data-sliver]"); if (s) { store.set("checkin:" + isoDay(new Date()), true); location.hash = s.dataset.sliver; }
  });
  $("#exitFocus").onclick = () => document.body.classList.remove("focus");
}
function setCurrent(id) { $$("[data-go]").forEach(b => { if (b.dataset.go === id) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current"); }); }

const VIEWS = { welcome: viewWelcome, journal: viewJournal, insights: viewInsights, timeline: viewTimeline, settings: viewSettings };
function skeleton() {
  return `<div class="view" aria-busy="true"><div class="skel" style="height:38px;width:50%;margin-bottom:18px"></div><div class="stack"><div class="skel" style="height:150px"></div><div class="skel" style="height:90px"></div><div class="skel" style="height:90px"></div></div></div>`;
}
let routeToken = 0, curView = "journal";
const ROUTE_ALIAS = { companion: "ask", vent: "vent" };
function resolveRoute() {
  const id = location.hash.slice(1);
  if (ROUTE_ALIAS[id]) { state.mode = ROUTE_ALIAS[id]; try { history.replaceState(null, "", "#journal"); } catch { /* ignore */ } return "journal"; }
  return VIEWS[id] ? id : (needsCheckin() ? "welcome" : "journal"); }
function route() {
  micStop();
  const name = resolveRoute(); curView = name;
  document.body.classList.toggle("welcome", name === "welcome");
  if (name !== "vent") document.body.classList.remove("focus");
  setCurrent(name);
  const token = ++routeToken, v = $("#view");
  const paint = () => { if (token !== routeToken) return; v.innerHTML = `<div class="view">${VIEWS[name]()}</div>`; bind[name] && bind[name](); window.scrollTo(0, 0); };
  if (!state.seen.has(name) && (name === "insights" || name === "journal") && name !== "welcome") { state.seen.add(name); v.innerHTML = skeleton(); setTimeout(paint, 380); }
  else { state.seen.add(name); paint(); }
}
function repaint() { const w = $(".view"); if (!w) return; w.innerHTML = VIEWS[curView](); bind[curView] && bind[curView](); }

/* ---------- WELCOME (first screen) ---------- */
function face(n) {
  const mouths = { 1: "M10 24q6-6 12 0", 2: "M10 23q6-3 12 0", 3: "M10 22h12", 4: "M10 21q6 4 12 0", 5: "M9 20q7 8 14 0" };
  return `<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><circle cx="16" cy="16" r="13"/><path d="M11 13v1.5M21 13v1.5"/><path d="${mouths[n]}"/></svg>`;
}
const WQ = [
  () => ({ id: "mood", text: "How was your day?", faces: true }),
  a => a.mood && a.mood <= 2
    ? { id: "factor", text: "What weighed on you most?", opts: ["Duty or training", "Commanders", "Family and home", "Sleep", "Fitness", "Something else"] }
    : { id: "factor", text: "What went well?", opts: ["Training", "My buddies", "Got some rest", "Made progress", "Something else"] },
  () => ({ id: "stress", text: "How stressed do you feel right now?", scale: STRESS }),
  () => ({ id: "energy", text: "And how is your energy?", scale: ENERGY })
];
function viewWelcome() {
  return `<div class="welcome-wrap"><div class="w-card" id="wCard"></div></div>`;
}
function wRender() {
  const el = $("#wCard"); if (!el) return;
  const w = state.w;
  if (w.done) { el.innerHTML = wEnd(); bindWelcomeEnd(); return; }
  const q = WQ[w.step](w.answers), cur = w.answers[q.id];
  el.innerHTML = `<p class="w-hello">${greeting()}. A few quick questions. Skip anything you like.</p>
    <div class="w-dots" aria-hidden="true">${WQ.map((_, i) => `<i class="${i <= w.step ? "on" : ""}"></i>`).join("")}</div>
    <div class="w-body in" id="wBody"><h1 class="w-q">${q.text}</h1>${wControl(q, cur)}
      <input class="w-field" id="wNote" maxlength="140" placeholder="Add a short note (optional)" aria-label="Short note">
      <div class="w-actions"><button class="w-link" id="wSkip">Skip</button><button class="w-btn" id="wNext">${w.step === WQ.length - 1 ? "Finish" : "Next"}</button></div></div>`;
  bindWelcomeQ(q);
}
function wControl(q, cur) {
  if (q.faces) return `<div class="faces" role="group" aria-label="Mood">${MOODS.map(([l, n]) => `<button class="face" data-face="${n}" aria-pressed="${cur === n}">${face(n)}<span>${l}</span></button>`).join("")}</div>`;
  if (q.opts) return `<div class="w-opts" role="group">${q.opts.map(o => `<button class="w-opt" data-opt="${esc(o)}" aria-pressed="${cur === o}">${o}</button>`).join("")}</div>`;
  return `<div class="w-opts" role="group">${q.scale.map((o, i) => `<button class="w-opt" data-sc="${i + 1}" aria-pressed="${cur === i + 1}">${o}</button>`).join("")}</div>`;
}
function bindWelcomeQ(q) {
  const w = state.w, root = $("#wBody"); let timer;
  const pick = (btn, val) => {
    w.answers[q.id] = val; $$("[data-face],[data-opt],[data-sc]", root).forEach(b => b.setAttribute("aria-pressed", b === btn));
    clearTimeout(timer); if (!$("#wNote").value.trim()) timer = setTimeout(wAdvance, 420);
  };
  $$("[data-face]", root).forEach(b => b.onclick = () => pick(b, +b.dataset.face));
  $$("[data-opt]", root).forEach(b => b.onclick = () => pick(b, b.dataset.opt));
  $$("[data-sc]", root).forEach(b => b.onclick = () => pick(b, +b.dataset.sc));
  $("#wNext").onclick = () => { clearTimeout(timer); wAdvance(); };
  $("#wSkip").onclick = () => { clearTimeout(timer); delete w.answers[q.id]; $("#wNote").value = ""; wAdvance(); };
  $("#wNote").oninput = () => clearTimeout(timer);
  $("#wNote").onkeydown = e => { if (e.key === "Enter") { clearTimeout(timer); wAdvance(); } };
}
function wAdvance() {
  const w = state.w, body = $("#wBody"); if (!body || body.classList.contains("out")) return;
  const note = $("#wNote")?.value.trim(); if (note) w.notes.push(note);
  body.classList.remove("in"); body.classList.add("out");
  setTimeout(() => { if (w.step === WQ.length - 1) wFinish(); else { w.step++; wRender(); } }, 220);
}
function wFinish() {
  const w = state.w, a = w.answers, iso = isoDay(new Date()), any = a.mood || a.stress || a.energy || a.factor || w.notes.length;
  w.done = true; store.set("checkin:" + iso, true);
  if (any) {
    const logs = store.get("logs", {}); logs[iso] = { mood: a.mood || null, stress: a.stress || null, energy: a.energy || null, factor: a.factor || null, note: w.notes.join(" ") }; store.set("logs", logs); syncCheckins();
    const bits = [];
    if (a.mood) bits.push("Mood: " + MOODS[a.mood - 1][0] + ".");
    if (a.stress) bits.push("Stress: " + STRESS[a.stress - 1] + ".");
    if (a.energy) bits.push("Energy: " + ENERGY[a.energy - 1] + ".");
    if (a.factor) bits.push((a.mood && a.mood <= 2 ? "Weighing on me: " : "Went well: ") + a.factor + ".");
    if (w.notes.length) bits.push(w.notes.join(" "));
    const ents = getEntries(); ents.push({ id: Date.now(), ts: Date.now(), type: "check-in", tags: ["check-in"], text: "Check-in. " + bits.join(" ") }); store.set("entries", ents);
  }
  wRender();
}
function wEnd() {
  const a = state.w.answers, heavy = (a.stress && a.stress >= 4) || (a.mood && a.mood <= 1);
  const line = !Object.keys(a).length ? "Nothing logged today, and that is fine. Your journal is ready when you are."
    : heavy ? "Thank you for being honest. Today sounds heavy. The Companion can help you plan a next step, and your journal is here if you want to write it out."
    : a.mood && a.mood >= 4 ? "Good to hear. Writing down what went well makes it easier to see the pattern later."
    : "Logged. Small check-ins like this add up to a clear picture over time.";
  return `<div class="w-end"><p class="w-hello">${greeting()}.</p><h1 class="w-q">Thanks for checking in.</h1><p>${line}</p>
    <div class="row"><button class="w-btn" id="wDone">Open my journal</button><button class="w-btn ghost" id="wTalk">Talk it through</button></div></div>`;
}
function bindWelcomeEnd() { $("#wDone").onclick = () => { location.hash = "journal"; }; $("#wTalk").onclick = () => { state.mode = "ask"; location.hash = "journal"; }; }

/* ---------- JOURNAL (write, ask and vent in one place) ---------- */
const MODES = {
  note: { label: "Note", ph: "What happened today?", hint: "" },
  ask: { label: "Ask", ph: "Ask about anything in National Service life", hint: "NS topics only, based on official guidance" },
  vent: { label: "Vent", ph: "Start anywhere. Say it however it comes out.", hint: "Private. Not analysed unless you ask" }
};
const TYPE_LABEL = { written: "Note", voice: "Voice", chat: "Conversation", "check-in": "Check-in", vent: "Vent" };
const FILTERS = [["all", "All"], ["note", "Notes"], ["chat", "Conversations"], ["vent", "Vents"]];
const fmtTime = d => new Date(d).toLocaleTimeString("en-SG", { hour: "numeric", minute: "2-digit" });
const dayLabel = d => { const n = daysBetween(d, new Date()); return n === 0 ? "Today" : n === 1 ? "Yesterday" : fmtDate(d); };
function highlight(text, q) {
  const safe = esc(text); if (!q) return safe;
  return safe.replace(new RegExp("(" + esc(q).replace(/[.*+?^$\{}()|[\]\\]/g, "\\$&") + ")", "gi"), "<mark>$1</mark>");
}
function chatParts(e) {
  if (e.reply) return { me: e.text, ai: e.reply };
  const m = /^Me: ([\s\S]*?)\nCompanion: ([\s\S]*)$/.exec(e.text);
  return m ? { me: m[1], ai: { text: m[2], sources: [] } } : { me: e.text, ai: null };
}
function filteredEntries() {
  const q = $("#q").value.trim().toLowerCase(), f = state.jFilter;
  return getEntries().slice().sort((a, b) => a.ts - b.ts)
    .filter(e => f === "all" || (f === "note" ? ["written", "voice", "check-in"].includes(e.type) : e.type === f))
    .filter(e => { if (!q) return true; const p = e.type === "chat" ? chatParts(e) : { me: e.text, ai: null }; return (p.me + " " + (p.ai ? p.ai.text : "")).toLowerCase().includes(q) || e.tags.some(t => t.includes(q)); });
}
function aiBubble(m, q, fresh) {
  const src = getSet().sources ? (m.sources || []).map(k => '<span class="chip green">' + esc(SOURCES[k]) + "</span>").join("") : "";
  return '<div class="msg ai' + (fresh ? " fresh" : "") + '">' + highlight(m.text, q) + (m.flag ? '<div class="flag">' + esc(m.flag) + "</div>" : "") + (src ? '<div class="src">' + src + "</div>" : "")
    + (m.contact ? '<a class="btn sm wa" href="' + waLink() + '" target="_blank" rel="noopener">Message ' + WA_SHOW + " on WhatsApp</a>" : "") + "</div>";
}
function entryHtml(e, q) {
  const fr = id => state.fresh.has(id) ? " fresh" : "";
  const p = e.type === "chat" ? chatParts(e) : { me: e.text, ai: e.reply || null };
  const label = e.type === "written" || e.type === "chat" ? "" : '<span class="chip' + (e.type === "vent" ? " private" : "") + '">' + (e.type === "vent" ? "Private vent" : TYPE_LABEL[e.type] || esc(e.type)) + "</span>";
  const acts = (e.type === "chat" ? "" : '<button class="link-btn" data-edit="' + e.id + '">Edit</button>') + (e.type === "vent" ? '<button class="link-btn" data-ovp="' + e.id + '">Overview</button>' : "") + '<button class="link-btn" data-del="' + e.id + '">Delete</button>';
  return '<div class="eg" data-id="' + e.id + '"><div class="msg me' + (e.type === "vent" ? " vent" : "") + fr(e.id) + '"><span class="m-text">' + highlight(p.me, q) + '</span></div>'
    + '<div class="m-meta"><time>' + fmtTime(e.ts) + "</time>" + label + e.tags.map(t => '<span class="chip green">' + esc(t) + "</span>").join("") + '<span class="m-acts">' + acts + "</span></div>"
    + (e.type === "vent" ? '<div class="overview muted small"></div>' : "")
    + (p.ai ? aiBubble(p.ai, q, state.fresh.has("r" + e.id)) : "") + "</div>";
}
function streamHtml() {
  const q = $("#q") ? $("#q").value.trim() : "", list = filteredEntries();
  if (!list.length) return '<div class="empty">' + (q ? 'Nothing matches "' + esc(q) + '". Try another word, such as sleep or commander.' : "Nothing here yet. Write, ask or vent below.") + "</div>";
  let last = "";
  return list.map(e => { const k = isoDay(e.ts), head = k === last ? "" : '<div class="day">' + dayLabel(e.ts) + "</div>"; last = k; return head + entryHtml(e, q); }).join("");
}
function viewJournal() {
  const m = state.mode;
  return '<div class="page-head"><h1>' + greeting() + '</h1><p>Write it down, ask the Companion, or let it out. It all lands in one timeline, and vents stay private.</p></div>'
    + '<div class="j-tools"><div class="chips-row" id="jTools" role="group" aria-label="Filter">' + FILTERS.map(([k, l]) => '<button class="opt" data-f="' + k + '" aria-pressed="' + (state.jFilter === k) + '">' + l + "</button>").join("") + '</div><button class="btn quiet sm" id="reCheck" type="button">Daily check-in</button></div>'
    + '<p class="muted small" id="jCount"></p>'
    + '<div class="stream" id="jList" aria-live="polite">' + streamHtml() + "</div>"
    + '<div class="dock"><div class="suggest" id="sug" hidden>' + ["I only slept four hours", "My sergeant shouted at me", "Worried about IPPT"].map(x => '<button type="button">' + x + "</button>").join("") + "</div>"
    + '<form class="composer2 mode-' + m + '" id="jForm"><label class="sr" for="jText">Your message</label><textarea id="jText" rows="1" placeholder="' + esc(MODES[m].ph) + '"></textarea>'
    + '<div class="c-row"><div class="modes" id="jModes" role="group" aria-label="What is this?">' + Object.entries(MODES).map(([k, v]) => '<button type="button" data-mode="' + k + '" aria-pressed="' + (m === k) + '">' + v.label + "</button>").join("") + "</div>"
    + '<span class="c-hint muted small" id="jHint">' + MODES[m].hint + '</span><button class="round alt" id="jMic" type="button" aria-label="Start voice input">' + icon("mic") + '</button><button class="round" id="jSend" type="submit" aria-label="Send">' + icon("send") + "</button></div></form></div>";
}
function refreshJournal() {
  const list = $("#jList"); if (!list) return;
  list.innerHTML = streamHtml();
  const q = $("#q").value.trim(), n = filteredEntries().length;
  $("#jCount").textContent = q ? n + " result" + (n === 1 ? "" : "s") + " across your logs" : "";
}
const toBottom = () => requestAnimationFrame(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "smooth" }));
function typing(on) {
  const box = $("#jList"); if (!box) return; $("#typing")?.remove();
  if (on) { box.insertAdjacentHTML("beforeend", '<div class="msg ai typing" id="typing" aria-label="Companion is typing"><i></i><i></i><i></i></div>'); toBottom(); }
}
function autoTags(t) {
  const m = { sleep: /sleep|tired|fatigue/i, duty: /duty|guard/i, commander: /sergeant|commander|sir\b/i, family: /family|wedding|parents/i, fitness: /ippt|run|fitness|injur/i, stress: /stress|anxious|worried|pressure/i };
  return Object.keys(m).filter(k => m[k].test(t));
}
function companionReply(id, text) {
  typing(true);
  setTimeout(() => {
    const r = mockReply(text);
    if (getSet().brief && !CRISIS.test(text)) { const p = r.text.split("\n\n"); if (p.length > 2) r.text = p[0] + "\n\n" + p[p.length - 1]; }
    const ents = getEntries(), e = ents.find(x => x.id === id); if (e) { e.reply = r; store.set("entries", ents); }
    state.fresh.delete(id); state.fresh.add("r" + id);
    if ($("#jList")) { typing(false); refreshJournal(); toBottom(); }
  }, 1000);
}

/* ---------- INSIGHTS (simplified) ---------- */
const METRICS = { mood: { label: "Mood", max: 5, color: "#1f5a43", scale: "out of 5" }, stress: { label: "Stress", max: 10, color: "#9a4a36", scale: "out of 10" }, energy: { label: "Energy", max: 10, color: "#9c7a2e", scale: "out of 10" } };
function lineChart(data, { min, max, color, w = 640, h = 220 }) {
  const pl = 30, pr = 10, pt = 12, pb = 24, n = data.length;
  const x = i => pl + (i / (n - 1)) * (w - pl - pr), y = v => pt + (1 - (v - min) / (max - min)) * (h - pt - pb);
  let s = `<svg class="chart" viewBox="0 0 ${w} ${h}" role="img" aria-label="Trend over the last ${n} days">`;
  [min, (min + max) / 2, max].forEach(t => { s += `<line class="grid-l" x1="${pl}" x2="${w - pr}" y1="${y(t)}" y2="${y(t)}"/><text x="${pl - 6}" y="${y(t) + 4}" text-anchor="end">${Number.isInteger(t) ? t : t.toFixed(1)}</text>`; });
  [0, Math.floor((n - 1) / 2), n - 1].forEach(i => { s += `<text x="${x(i)}" y="${h - 5}" text-anchor="${i === 0 ? "start" : i === n - 1 ? "end" : "middle"}">${fmtShort(addDays(new Date(), i - (n - 1)))}</text>`; });
  const has = data.map((v, i) => i).filter(i => data[i] != null), a = has[0], b = has[has.length - 1]; // empty days are skipped
  const pts = has.map((i, k) => `${k ? "L" : "M"}${x(i).toFixed(1)} ${y(data[i]).toFixed(1)}`).join("");
  s += `<path class="area" d="${pts}L${x(b)} ${y(min)}L${x(a)} ${y(min)}Z" fill="${color}" fill-opacity=".12"/>`;
  s += `<path class="draw" pathLength="1" d="${pts}" fill="none" stroke="${color}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>`;
  s += `<circle cx="${x(b)}" cy="${y(data[b])}" r="4.5" fill="${color}"/>`;
  return s + "</svg>";
}
function topFactors() {
  const logs = store.get("logs", {}), f = FACTORS.map(([n, v]) => [n, v]);
  if (!ORD_DEMO) { // real accounts: share of rough days each factor was named on
    const c = {}; let n = 0;
    Object.values(logs).forEach(l => { const k = FACTOR_MAP[l.factor]; if (k && l.mood && l.mood <= 2) { c[k] = (c[k] || 0) + 1; n++; } });
    return Object.entries(c).map(([k, v]) => [k, Math.round(100 * v / n)]).sort((a, b) => b[1] - a[1]).slice(0, 3);
  }
  Object.values(logs).forEach(l => { const name = FACTOR_MAP[l.factor]; const row = f.find(r => r[0] === name); if (row && l.mood && l.mood <= 2) row[1] = Math.min(100, row[1] + 8); });
  return f.sort((a, b) => b[1] - a[1]).slice(0, 3);
}
function viewInsights() {
  const S = getSeries(), r = state.range, m = state.metric, M = METRICS[m];
  const cur = k => S[k].slice(-r).filter(v => v != null), prev = k => S[k].slice(-r * 2, -r).filter(v => v != null);
  const d = avg(cur(m)) - (prev(m).length ? avg(prev(m)) : avg(cur(m))), few = cur(m).length < 2, tf = topFactors();
  const name = { mood: "Your mood", stress: "Your stress", energy: "Your energy" }[m];
  const sentence = few ? `Do the daily check-in on a few days and your ${m} trend appears here.` : Math.abs(d) < .15 ? `${name} has been steady over the last ${r} days.` : `${name} is ${d > 0 ? "up" : "down"} ${Math.abs(d).toFixed(1)} compared with the previous ${r} days.${m === "stress" && d > 0 ? " Check what is driving it below." : ""}`;
  const tile = k => `<button class="tile" data-metric="${k}" aria-pressed="${m === k}"><span>${METRICS[k].label}</span><b>${cur(k).length ? avg(cur(k)).toFixed(1) : "-"}</b><span>${METRICS[k].scale}</span></button>`;
  return `<div class="page-head row between"><div><h1>Insights</h1><p>How you have been feeling, and what is pulling on you most.</p></div>
    <div class="switch" role="group" aria-label="Range"><button data-r="7" aria-pressed="${r === 7}">7 days</button><button data-r="30" aria-pressed="${r === 30}">30 days</button></div></div>
  <div class="tiles" role="group" aria-label="Choose a measure">${tile("mood")}${tile("stress")}${tile("energy")}</div>
  <section class="card"><p class="sentence" style="margin-bottom:14px">${sentence}</p>${few ? "" : lineChart(S[m].slice(-r), { min: 1, max: M.max, color: M.color })}</section>
  <section class="card" style="margin-top:16px"><div class="card-head"><h2>What affects you most</h2></div>
    ${tf.length ? "" : `<p class="muted small">Shows up once you have checked in on a rough day and picked what weighed on you.</p>`}<div class="bars">${tf.map(([n, v], i) => `<div class="bar-row"><div class="top"><span>${n}</span><span class="muted">${v}%</span></div><div class="bar" role="img" aria-label="${n} ${v} percent"><i class="${i === 0 ? "hi" : ""}" data-w="${v}"></i></div></div>`).join("")}</div></section>`;
}

/* ---------- TIMELINE ---------- */
const tl = { view: "list", month: null, sel: isoDay(new Date()), form: null };
function ordInfo() {
  const enlist = parseIso(store.get("enlist", "2025-07-01")), ord = parseIso(store.get("ord", "2027-06-30")), today = startOfDay(new Date());
  const total = Math.max(1, daysBetween(enlist, ord)), done = Math.min(total, Math.max(0, daysBetween(enlist, today)));
  return { enlist, ord, total, done, left: Math.max(0, total - done), pct: done / total };
}
function getMs() {
  let m = store.get("ms");
  if (!m) {
    const o = ordInfo();
    m = [
      { id: 1, title: "Enlistment", date: isoDay(o.enlist), note: "Day one.", kind: "enlist" },
      { id: 2, title: "Basic Military Training complete", date: isoDay(addDays(o.enlist, 63)), note: "Passing out parade." },
      { id: 3, title: "Vocational training complete", date: isoDay(addDays(o.enlist, 168)), note: "" },
      { id: 4, title: "Halfway point", date: isoDay(addDays(o.enlist, Math.round(o.total / 2))), note: "Half your service done." },
      { id: 5, title: "Final 100 days", date: isoDay(addDays(o.ord, -100)), note: "" },
      { id: 6, title: "ORD", date: isoDay(o.ord), note: "Operationally Ready Date.", kind: "ord" }
    ];
    store.set("ms", m);
  }
  return m.slice().sort((a, b) => a.date.localeCompare(b.date));
}
const rel = iso => { const n = daysBetween(new Date(), parseIso(iso)); return n === 0 ? "Today" : n > 0 ? `In ${n} day${n === 1 ? "" : "s"}` : `${-n} day${n === -1 ? "" : "s"} ago`; };
function msFormHtml() {
  const f = tl.form, ms = f.id ? getMs().find(m => m.id === f.id) : null;
  return `<form class="ms-form card" id="msForm" style="margin-bottom:16px" novalidate>
    <label>Title<input class="field" id="msTitle" maxlength="60" value="${esc(ms ? ms.title : "")}" placeholder="For example: Live firing"></label>
    <label>Date<input class="field" type="date" id="msDate" value="${ms ? ms.date : f.date}"></label>
    <label>Note (optional)<input class="field" id="msNote" maxlength="120" value="${esc(ms ? ms.note || "" : "")}" placeholder="Anything to remember"></label>
    <div class="row"><button class="btn" type="submit" id="msSave">${ms ? "Save changes" : "Add milestone"}</button><button class="btn quiet" type="button" data-act="cancel">Cancel</button></div></form>`;
}
function tlListHtml() {
  const ms = getMs(), today = isoDay(new Date()), nextId = (ms.find(m => m.date >= today) || {}).id;
  return `<ol class="tl">${ms.map(m => `<li class="${m.date < today ? "done" : m.id === nextId ? "next" : ""}"><span class="dot"></span><b>${esc(m.title)}</b><span class="when">${fmtDate(parseIso(m.date))} · ${rel(m.date)}</span>${m.note ? `<p class="note">${esc(m.note)}</p>` : ""}
    <div class="acts"><button class="btn quiet sm" data-act="edit:${m.id}">Edit</button>${m.kind ? "" : `<button class="btn quiet sm" data-act="del:${m.id}">Delete</button>`}</div></li>`).join("")}</ol>`;
}
function tlCalHtml() {
  const first = tl.month || (tl.month = new Date(parseIso(tl.sel).getFullYear(), parseIso(tl.sel).getMonth(), 1));
  const ms = getMs(), by = {}; ms.forEach(m => (by[m.date] = by[m.date] || []).push(m));
  const lead = (first.getDay() + 6) % 7, daysIn = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate(), total = Math.ceil((lead + daysIn) / 7) * 7;
  const today = isoDay(new Date()), ordIso = isoDay(ordInfo().ord);
  let cells = "";
  for (let i = 0; i < total; i++) {
    const d = addDays(first, i - lead), iso = isoDay(d), dim = d.getMonth() !== first.getMonth();
    cells += `<button class="cal-day ${dim ? "dim" : ""} ${iso === today ? "today" : ""} ${iso === tl.sel ? "sel" : ""} ${iso === ordIso ? "ord" : ""}" data-act="day:${iso}" aria-label="${fmtDate(d)}${by[iso] ? ", " + by[iso].length + " milestone" : ""}"><span>${d.getDate()}</span>${by[iso] ? "<i></i>" : ""}</button>`;
  }
  const evs = by[tl.sel] || [];
  return `<div class="cal-head"><button class="btn quiet sm" data-act="prev" aria-label="Previous month">${icon("left")}</button><h2>${first.toLocaleDateString("en-SG", { month: "long", year: "numeric" })}</h2><button class="btn quiet sm" data-act="next" aria-label="Next month">${icon("right")}</button></div>
    <div class="cal-grid">${["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(d => `<span class="cal-dow">${d}</span>`).join("")}${cells}</div>
    <div class="day-panel"><b>${fmtDate(parseIso(tl.sel))}</b>${evs.length ? evs.map(m => `<div><b>${esc(m.title)}</b>${m.note ? `<p class="muted small">${esc(m.note)}</p>` : ""}</div>`).join("") : `<p class="muted">Nothing planned on this day.</p>`}
      <div><button class="btn ghost sm" data-act="addday">Add a milestone on this day</button></div></div>`;
}
function viewTimeline() {
  const o = ordInfo();
  return `<div class="page-head"><h1>NS timeline</h1><p>Set your dates to see how far you have come, then add your own milestones.</p></div>
  <section class="card"><div class="dates">
      <div class="date-tile"><small>Enlistment</small><b>${fmtDate(o.enlist)}</b><input type="date" id="dEnlist" value="${isoDay(o.enlist)}" aria-label="Enlistment date"></div>
      <div class="date-tile"><small>ORD</small><b>${fmtDate(o.ord)}</b><input type="date" id="dOrd" value="${isoDay(o.ord)}" aria-label="ORD date"></div></div>
    <div class="big-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(o.pct * 100)}"><i data-w="${(o.pct * 100).toFixed(1)}"></i></div>
    <p class="muted">${o.done} of ${o.total} days served (${Math.round(o.pct * 100)}%). ${o.left} days left.</p></section>
  <section class="card" style="margin-top:16px"><div class="card-head"><h2>Milestones</h2>
      <div class="row"><div class="switch" role="group" aria-label="View"><button data-tl="list" aria-pressed="${tl.view === "list"}">List</button><button data-tl="calendar" aria-pressed="${tl.view === "calendar"}">Calendar</button></div>
      <button class="btn sm" id="tlAdd" data-act="add">${icon("plus")}Add</button></div></div>
    ${tl.form ? msFormHtml() : ""}${tl.view === "list" ? tlListHtml() : tlCalHtml()}</section>`;
}

/* ---------- SETTINGS ---------- */
function seg(key, opts, cur) { return `<div class="switch" role="group">${opts.map(([v, l]) => `<button data-set="${key}" data-v="${v}" aria-pressed="${cur === v}">${l}</button>`).join("")}</div>`; }
function tog(key, on, label) { return `<button class="toggle" role="switch" data-tog="${key}" aria-checked="${on}" aria-label="${label}"></button>`; }
function viewSettings() {
  const s = getSet();
  return `<div class="page-head"><h1>Settings</h1><p>Make the app yours. Changes save automatically.</p></div>
  <h2 class="set-title">Appearance</h2><section class="card set-group">
    <div class="set-row"><div><b>Theme</b><small>Washi paper or deep green night</small></div>${seg("theme", [["light", "Light"], ["dark", "Dark"]], s.theme)}</div>
    <div class="set-row"><div><b>Text size</b></div>${seg("text", [["small", "Small"], ["medium", "Medium"], ["large", "Large"]], s.text)}</div>
    <div class="set-row"><div><b>Animations</b><small>Turn off for a calmer, still interface</small></div>${tog("motion", s.motion, "Animations")}</div></section>
  <h2 class="set-title">Daily routine</h2><section class="card set-group">
    <div class="set-row"><div><b>Your name</b><small>Used in greetings</small></div><input class="field" id="setName" maxlength="24" value="${esc(s.name)}" placeholder="Optional" aria-label="Your name"></div>
    <div class="set-row"><div><b>Daily check-in on open</b><small>Show the quick questions first each day</small></div>${tog("checkin", s.checkin, "Daily check-in on open")}</div></section>
  <h2 class="set-title">Companion</h2><section class="card set-group">
    <div class="set-row"><div><b>Reply length</b></div>${seg("brief", [["false", "Detailed"], ["true", "Brief"]], String(s.brief))}</div>
    <div class="set-row"><div><b>Show sources</b><small>Cite the guidance behind each reply</small></div>${tog("sources", s.sources, "Show sources")}</div>
    <div class="set-row"><div><b>Voice language</b><small>For speaking instead of typing</small></div><select class="field" id="setLang" aria-label="Voice language"><option value="en-SG">English (Singapore)</option><option value="en-GB">English (UK)</option><option value="en-US">English (US)</option><option value="zh-CN">Chinese (Mandarin)</option><option value="ms-MY">Malay</option></select></div></section>
  ${sb ? (() => { const p = prof(); return `<h2 class="set-title">Account</h2><section class="card set-group">
    ${p ? `<div class="set-row"><div><b>Share check-in scores</b><small>Welfare staff see your mood, stress and energy scores and your platoon. Never your journal, Ask or Vent text. Turning this off deletes the scores already shared.</small></div>${tog("share", p.share, "Share check-in scores")}</div>` : ""}
    ${p ? "" : `<div class="set-row"><div><b>Staff account</b><small>This account has no recruit profile, so check-ins stay on this phone and are not shared. To test sharing, sign out and create a recruit account with another email.</small></div></div>`}
    <div class="set-row"><div><b>Signed in</b><small>${esc(me.email)}${p ? " · " + esc(ordUnit(p)) + (p.section ? " · " + esc(p.section) : "") : ""}</small></div><button class="btn quiet sm" id="signOut">Sign out</button></div></section>`; })() : ""}
  <h2 class="set-title">Your data</h2><section class="card set-group">
    <div class="set-row"><div><b>Erase everything</b><small>Removes entries, vents, check-ins and settings from this device${sb ? ", and any scores you shared" : ""}</small></div><button class="btn danger sm" id="eraseBtn">Erase all data</button></div></section>
  <p class="muted small" style="margin-top:22px">Ordinal is a prototype and not an official MINDEF or SAF service. Companion replies are scripted samples for now.</p>`;
}

/* ---------- bindings ---------- */
const bind = {
  welcome() { wRender(); },
  journal() {
    const ta = $("#jText"), jm = $("#jMic"), form = $("#jForm");
    ta.value = store.get("journalDraft", "");
    const grow = () => { ta.style.height = "auto"; ta.style.height = Math.min(ta.scrollHeight, 220) + "px"; };
    const sync = () => {
      const m = state.mode; form.className = "composer2 mode-" + m; ta.placeholder = MODES[m].ph; $("#jHint").textContent = MODES[m].hint;
      $$("#jModes [data-mode]").forEach(b => b.setAttribute("aria-pressed", b.dataset.mode === m));
      $("#sug").hidden = !(m === "ask" && !ta.value.trim());
    };
    ta.oninput = () => { store.set("journalDraft", ta.value); grow(); sync(); };
    $("#jModes").onclick = e => { const b = e.target.closest("[data-mode]"); if (!b) return; state.mode = b.dataset.mode; sync(); ta.focus(); };
    jm.onclick = () => { state.jVoice = true; micToggle(jm, ta); };
    $$("#sug button").forEach(b => b.onclick = () => { ta.value = b.textContent; store.set("journalDraft", ta.value); grow(); sync(); form.requestSubmit(); });
    form.onsubmit = e => {
      e.preventDefault();
      const t = ta.value.trim(); if (!t) { toast("Write or say something first"); return; }
      micStop(); const m = state.mode, ents = getEntries();
      const en = { id: Date.now(), ts: Date.now(), type: m === "vent" ? "vent" : m === "ask" ? "chat" : state.jVoice ? "voice" : "written", tags: m === "vent" ? [] : autoTags(t), text: t };
      if (m !== "ask" && CRISIS.test(t)) en.reply = mockReply(t); // notes and vents get the crisis support reply too
      ents.push(en); store.set("entries", ents); state.fresh.add(en.id);
      ta.value = ""; store.set("journalDraft", ""); state.jVoice = false; grow(); sync();
      state.jFilter = "all"; $$("#jTools [data-f]").forEach(x => x.setAttribute("aria-pressed", x.dataset.f === "all"));
      $("#q").value = ""; refreshJournal(); toBottom();
      if (m === "ask") companionReply(en.id, t); else toast(m === "vent" ? "Saved privately" : "Entry saved");
    };
    ta.onkeydown = e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); form.requestSubmit(); } };
    $("#reCheck").onclick = () => { state.w = newW(); location.hash = "welcome"; };
    $$("#jTools [data-f]").forEach(b => b.onclick = () => { state.jFilter = b.dataset.f; $$("#jTools [data-f]").forEach(x => x.setAttribute("aria-pressed", x === b)); refreshJournal(); });
    $("#jList").onclick = e => {
      const d = e.target.closest("[data-del]"), ed = e.target.closest("[data-edit]"), ov = e.target.closest("[data-ovp]");
      if (d) {
        const ents = getEntries(), k = ents.findIndex(x => x.id == d.dataset.del); if (k < 0) return;
        const [gone] = ents.splice(k, 1); store.set("entries", ents); refreshJournal();
        const t = document.createElement("div"); t.className = "toast"; t.style.animationDuration = "6s"; t.setAttribute("role", "status");
        t.append("Entry deleted ");
        const u = document.createElement("button"); u.className = "link-btn"; u.textContent = "Undo"; u.style.color = "inherit";
        u.onclick = () => { const cur = getEntries(); cur.push(gone); store.set("entries", cur); t.remove(); refreshJournal(); };
        t.append(u); document.body.appendChild(t); setTimeout(() => t.remove(), 6000);
      } else if (ed) {
        const ents = getEntries(), en = ents.find(x => x.id == ed.dataset.edit); if (!en) return;
        const g = ed.closest(".eg");
        $(".m-text", g).parentElement.outerHTML = '<textarea class="field edit-area" aria-label="Edit entry">' + esc(en.text) + "</textarea>";
        $(".m-acts", g).innerHTML = '<button class="btn sm" data-ok type="button">Save</button><button class="link-btn" data-no type="button">Cancel</button>';
        const area = $(".edit-area", g); area.focus();
        $("[data-no]", g).onclick = refreshJournal;
        $("[data-ok]", g).onclick = () => {
          const t = area.value.trim(); if (!t) { toast("An entry cannot be empty"); return; }
          en.text = t; if (en.type !== "vent") en.tags = autoTags(t); store.set("entries", ents); refreshJournal(); toast("Entry updated");
        };
      } else if (ov) {
        const en = getEntries().find(x => x.id == ov.dataset.ovp), out = $(".overview", ov.closest(".eg"));
        if (en && out) out.textContent = out.textContent ? "" : ventOverview(en.text);
      }
    };
    sync(); grow(); refreshJournal();
    requestAnimationFrame(() => requestAnimationFrame(() => window.scrollTo(0, document.documentElement.scrollHeight)));
  },
  insights() {
    const v = $("#view");
    v.onclick = e => {
      const r = e.target.closest("[data-r]"), m = e.target.closest("[data-metric]");
      if (r) { state.range = +r.dataset.r; repaint(); } else if (m) { state.metric = m.dataset.metric; repaint(); }
    };
    requestAnimationFrame(() => requestAnimationFrame(() => $$("[data-w]").forEach(el => el.style.width = el.dataset.w + "%")));
  },
  timeline() {
    const v = $("#view");
    requestAnimationFrame(() => requestAnimationFrame(() => $$("[data-w]").forEach(el => el.style.width = el.dataset.w + "%")));
    v.onchange = e => {
      if (e.target.id !== "dEnlist" && e.target.id !== "dOrd") return;
      const a = $("#dEnlist").value, b = $("#dOrd").value;
      if (!a || !b || b <= a) { toast("ORD must be after enlistment"); repaint(); return; }
      store.set("enlist", a); store.set("ord", b);
      const ms = store.get("ms"); if (ms) { ms.forEach(m => { if (m.kind === "enlist") m.date = a; if (m.kind === "ord") m.date = b; }); store.set("ms", ms); }
      repaint(); toast("Dates updated");
    };
    v.onsubmit = e => {
      e.preventDefault(); if (e.target.id !== "msForm") return;
      const title = $("#msTitle").value.trim(), date = $("#msDate").value, note = $("#msNote").value.trim();
      if (!title) { toast("Give the milestone a title"); return; } if (!date) { toast("Pick a date"); return; }
      const all = store.get("ms") || (getMs(), store.get("ms"));
      if (tl.form.id) { const m = all.find(x => x.id === tl.form.id); if (m) { m.title = title; m.date = date; m.note = note; if (m.kind === "enlist") store.set("enlist", date); if (m.kind === "ord") store.set("ord", date); } }
      else all.push({ id: Date.now(), title, date, note });
      store.set("ms", all); tl.sel = date; tl.month = null; tl.form = null; repaint(); toast("Milestone saved");
    };
    v.onclick = e => {
      const t = e.target.closest("[data-tl]"); if (t) { tl.view = t.dataset.tl; repaint(); return; }
      const b = e.target.closest("[data-act]"); if (!b) return;
      const [act, arg] = b.dataset.act.split(":");
      if (act === "add") { tl.form = { id: null, date: tl.sel }; repaint(); $("#msTitle")?.focus(); }
      else if (act === "addday") { tl.form = { id: null, date: tl.sel }; repaint(); $("#msTitle")?.focus(); }
      else if (act === "cancel") { tl.form = null; repaint(); }
      else if (act === "edit") { tl.form = { id: +arg }; repaint(); $("#msTitle")?.focus(); }
      else if (act === "del") {
        if (b.dataset.armed) { store.set("ms", (store.get("ms") || []).filter(m => m.id !== +arg)); repaint(); toast("Milestone deleted"); }
        else { b.dataset.armed = "1"; b.textContent = "Confirm delete"; setTimeout(() => { if (b.isConnected) { delete b.dataset.armed; b.textContent = "Delete"; } }, 3500); }
      }
      else if (act === "prev" || act === "next") { tl.month = new Date(tl.month.getFullYear(), tl.month.getMonth() + (act === "next" ? 1 : -1), 1); repaint(); }
      else if (act === "day") { tl.sel = arg; repaint(); }
    };
  },
  settings() {
    const v = $("#view"), s = getSet();
    $("#setLang").value = s.lang;
    const save = patch => { store.set("settings", { ...getSet(), ...patch }); applySettings(); };
    v.onclick = e => {
      const sb = e.target.closest("[data-set]"), tb = e.target.closest("[data-tog]");
      if (sb) { const k = sb.dataset.set; let val = sb.dataset.v; if (k === "brief") val = val === "true"; save({ [k]: val }); repaint(); }
      else if (tb && tb.dataset.tog === "share") setShare(tb.getAttribute("aria-checked") !== "true");
      else if (tb) { const k = tb.dataset.tog; save({ [k]: tb.getAttribute("aria-checked") !== "true" }); repaint(); }
    };
    $("#setName").oninput = e => save({ name: e.target.value });
    $("#setLang").onchange = e => save({ lang: e.target.value });
    const so = $("#signOut"); if (so) so.onclick = async () => { await sb.auth.signOut(); location.reload(); };
    const eb = $("#eraseBtn");
    eb.onclick = () => {
      if (!eb.dataset.armed) { eb.dataset.armed = "1"; eb.textContent = "Tap again to confirm"; setTimeout(() => { if (eb.isConnected) { delete eb.dataset.armed; eb.textContent = "Erase all data"; } }, 4000); return; }
      if (sb && prof()?.share) setShare(false); // also withdraws the shared scores
      const keep = prof(); store.clear(); if (keep) store.set("profile", { ...keep, share: false }); state.w = newW(); state.chat = [{ who: "ai", text: GREETING_MSG }]; state.seen.clear(); applySettings(); toast("All data erased"); location.hash = "welcome"; route();
    };
  }
};

$("#q").addEventListener("input", () => {
  if (curView !== "journal") { state.jFilter = "all"; location.hash = "journal"; } else refreshJournal();
});
/* ---------- account (not in the local demo) ---------- */
const sb = ORD_DEMO ? null : supabase.createClient(ORD_SB.url, ORD_SB.key);
let me = null;
const prof = () => store.get("profile", null); // cached so the app opens offline
async function syncCheckins() { // upsert is idempotent, so resending every log also catches up after offline days
  const p = prof(); if (!sb || !p || !p.share) return;
  const rows = Object.entries(store.get("logs", {})).map(([day, l]) => ({ user_id: me.id, day, mood: l.mood, stress: l.stress, energy: l.energy, factor: l.factor }));
  if (!rows.length) return;
  const { error } = await sb.from("checkins").upsert(rows); if (error) console.warn("Check-in sync failed:", error.message);
}
async function setShare(on) {
  const { error } = await sb.from("profiles").update({ share: on }).eq("id", me.id);
  if (error) { toast("Could not change sharing. Check your connection."); return; }
  if (!on) await sb.from("checkins").delete().eq("user_id", me.id);
  store.set("profile", { ...prof(), share: on }); if (on) await syncCheckins();
  toast(on ? "Check-in scores are now shared" : "Sharing off. Shared scores deleted"); if (curView === "settings") repaint();
}
async function start() {
  if (sb) {
    // offline: getSession retries an expired token for a long time, so open with the last signed-in account instead
    const saved = () => { try { return JSON.parse(localStorage.getItem("sb-dnwdymqfqrzhezkwfsxl-auth-token")); } catch { return null; } };
    const data = navigator.onLine ? (await sb.auth.getSession()).data : { session: saved() };
    if (!data.session?.user) { applySettings(); ordAuthScreen(sb, { recruit: true, sub: "Your journal stays on this phone. Welfare staff see your check-in scores only if you turn sharing on." }); return; }
    me = data.session.user; P = "ord." + me.id + ".";
    // not awaited: offline, the app opens from the cached profile instead of waiting on the network
    sb.from("profiles").select("name,company,platoon,section,share").eq("id", me.id).maybeSingle().then(({ data: p, error }) => {
      if (error) return;
      store.set("profile", p);
      if (!p) toast("This is a staff account. Check-ins stay on this phone. Recruits use their own account.");
      if (p?.name && !getSet().name) { store.set("settings", { ...getSet(), name: p.name.split(" ")[0].slice(0, 24) }); applySettings(); }
      if (curView === "settings") repaint();
      syncCheckins();
    });
  }
  buildNav(); applySettings();
  window.addEventListener("hashchange", route);
  if (!VIEWS[location.hash.slice(1)]) { const id = resolveRoute(); try { history.replaceState(null, "", "#" + id); } catch { location.hash = id; } }
  route();
}
start();

/* ---------- demo control (used by the walkthrough player) ---------- */
// Only in the local demo: any page could frame the live app and send "reset", which erases the journal.
if (ORD_DEMO) (function () {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const find = sel => $$(sel).find(el => el.getClientRects().length);
  let cur;
  function cursor() {
    if (!cur) {
      cur = document.createElement("div"); cur.id = "demoCursor"; cur.setAttribute("aria-hidden", "true"); cur.innerHTML = "<i></i>";
      cur.style.transition = "none"; cur.style.transform = `translate(${innerWidth * .55}px, ${innerHeight * .8}px)`;
      document.body.appendChild(cur); cur.getBoundingClientRect(); cur.style.transition = "";
    }
    return cur;
  }
  async function reveal(el) {
    const r = el.getBoundingClientRect();
    if (r.top < 90 || r.bottom > innerHeight - 90) { el.scrollIntoView({ behavior: "smooth", block: "center" }); await sleep(550); }
  }
  async function moveTo(el) {
    await reveal(el);
    const r = el.getBoundingClientRect(), c = cursor();
    c.style.opacity = 1; c.style.transform = `translate(${r.left + r.width / 2}px, ${r.top + Math.min(r.height / 2, 36)}px)`;
    await sleep(800); return c;
  }
  const cmds = {
    async reset() {
      micStop(); store.clear(); state.w = newW(); state.chat = [{ who: "ai", text: GREETING_MSG }]; state.jFilter = "all"; state.metric = "mood"; state.range = 30;
      tl.view = "list"; tl.month = null; tl.sel = isoDay(new Date()); tl.form = null; state.seen.clear();
      document.body.classList.remove("focus"); applySettings(); $("#q").value = ""; if (cur) cur.style.opacity = 0;
      window.scrollTo(0, 0);
      if (location.hash === "#welcome") route(); else location.hash = "welcome";
      await sleep(500);
    },
    async tap({ sel }) {
      const el = find(sel); if (!el) return;
      const c = await moveTo(el); c.classList.add("tap"); await sleep(160); el.click(); await sleep(260); c.classList.remove("tap");
    },
    async move({ sel }) { const el = find(sel); if (el) await moveTo(el); },
    async type({ sel, text }) {
      const el = find(sel); if (!el) return;
      const c = await moveTo(el); c.classList.add("tap"); el.focus(); await sleep(200); c.classList.remove("tap");
      el.value = ""; el.dispatchEvent(new Event("input", { bubbles: true }));
      for (const ch of text) { el.value += ch; el.dispatchEvent(new Event("input", { bubbles: true })); await sleep(34); }
      await sleep(250);
    },
    async scroll({ sel }) {
      if (!sel) { window.scrollTo({ top: 0, behavior: "smooth" }); await sleep(600); return; }
      const el = find(sel); if (!el) return;
      window.scrollTo({ top: el.getBoundingClientRect().top + scrollY - 90, behavior: "smooth" }); await sleep(800);
    },
    async hide() { if (cur) cur.style.opacity = 0; }
  };
  window.addEventListener("message", async e => {
    const m = e.data; if (!m || m.ord !== "cmd") return;
    try { await cmds[m.cmd]?.(m); } catch (err) { console.warn("demo command failed", err); }
    parent.postMessage({ ord: "ack", id: m.id }, "*");
  });
  parent.postMessage({ ord: "ready" }, "*");
})();
