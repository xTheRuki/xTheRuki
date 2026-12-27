/* ============================================================
   data.js  —  case generation engine (real-free logic, infinite levels)
   ============================================================ */

const CHAR_MODELS = ["femaleAdventurer","femalePerson","maleAdventurer","malePerson","robot","zombie"];

const ATTR_KEYS = ["height","hair","hat","glasses","handed","weapon","blood","shoes"];

const VALUE_POOLS = {
  height:  ["short","average","tall"],
  hair:    ["black","brown","blonde","red","gray","bald"],
  hat:     [true,false],
  glasses: [true,false],
  handed:  ["left","right"],
  shoes:   ["sneakers","boots","heels","sandals"],
  weapon:  ["knife","gun","rope","bat","poison","matches","wrench","none"],
  blood:   [true,false]
};

const METHODS = [
  { id:"stab",     weapon:"knife",   blood:true  },
  { id:"shoot",    weapon:"gun",     blood:false },
  { id:"poison",   weapon:"poison",  blood:false },
  { id:"strangle", weapon:"rope",    blood:false },
  { id:"blunt",    weapon:"bat",     blood:true  },
  { id:"wrench",   weapon:"wrench",  blood:true  },
  { id:"burn",     weapon:"matches", blood:false },
  { id:"drown",    weapon:"none",    blood:false },
  { id:"push",     weapon:"none",    blood:false }
];

const LOCATION_IDS = Object.keys(I18N.fa.locations); // 12 locations

/* ---------- helpers ---------- */
function mulberry32(a){
  return function(){
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function shuffle(arr, rng){
  const a = arr.slice();
  for (let i=a.length-1;i>0;i--){ const j=Math.floor(rng()*(i+1)); [a[i],a[j]]=[a[j],a[i]]; }
  return a;
}
function pick(arr, rng){ return arr[Math.floor(rng()*arr.length)]; }
function differentValue(key, cur, rng){
  const pool = VALUE_POOLS[key];
  let v; let guard=0;
  do { v = pick(pool, rng); guard++; } while (v === cur && guard < 20);
  return v;
}

/* ---------- the generator ---------- */
function genCase(level){
  const rng = mulberry32((level*2654435761) ^ 0x9e3779b9);
  const method = METHODS[Math.floor(rng()*METHODS.length)];

  // 2–3 extra distinguishing traits (besides weapon & blood from the method)
  const traitPool = ["height","hair","hat","glasses","handed","shoes"];
  const nExtra = 2 + Math.floor(rng()*2);            // 2 or 3
  const extraKeys = shuffle(traitPool, rng).slice(0, nExtra);

  const signature = { weapon: method.weapon, blood: method.blood };
  extraKeys.forEach(k => signature[k] = pick(VALUE_POOLS[k], rng));
  const sigKeys = Object.keys(signature);

  // three distinct character models
  const models = shuffle(CHAR_MODELS.slice(), rng).slice(0, 3);

  const suspects = models.map(m => ({
    model: m,
    height:  pick(VALUE_POOLS.height, rng),
    hair:    pick(VALUE_POOLS.hair, rng),
    hat:     pick(VALUE_POOLS.hat, rng),
    glasses: pick(VALUE_POOLS.glasses, rng),
    handed:  pick(VALUE_POOLS.handed, rng),
    shoes:   pick(VALUE_POOLS.shoes, rng),
    weapon:  pick(VALUE_POOLS.weapon, rng),
    blood:   pick(VALUE_POOLS.blood, rng)
  }));

  const killerIdx = Math.floor(rng()*3);
  Object.assign(suspects[killerIdx], signature);     // killer matches every clue

  // each innocent must fail at least one clue
  suspects.forEach((s,i) => {
    if (i === killerIdx) return;
    const flip = sigKeys[Math.floor(rng()*sigKeys.length)];
    s[flip] = differentValue(flip, signature[flip], rng);
  });

  // names / occupations / visual variety
  const nameIdxs = shuffle([...Array(I18N.fa.names.length).keys()], rng);
  suspects.forEach((s,i) => {
    s.nameIdx = nameIdxs[i];
    s.occIdx  = Math.floor(rng()*I18N.fa.occupations.length);
    s.hue     = Math.floor(rng()*360);
  });

  const locId = LOCATION_IDS[Math.floor(rng()*LOCATION_IDS.length)];
  const victimIdx = Math.floor(rng()*I18N.fa.victims.length);

  // clue display order (method clues first, then extras) – shuffle a bit
  const cluesOrder = shuffle(sigKeys.slice(), rng);

  return { level, method, signature, sigKeys, suspects, killerIdx, locId, victimIdx, cluesOrder };
}

if (typeof window !== "undefined"){ window.GEN = { genCase, METHODS, LOCATION_IDS, CHAR_MODELS, ATTR_KEYS, VALUE_POOLS }; }
