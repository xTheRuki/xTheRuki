/* ============================================================
   icons.js  —  icon + attribute-cell rendering
   ============================================================ */

const COLOR_MAP = {
  hair:  { black:"#15171c", brown:"#6b4a2b", blonde:"#e8c878", red:"#c0392b", gray:"#9aa0aa", bald:"#d9c3a5" },
  shoes: { sneakers:"#39d6e0", boots:"#8b5a2b", heels:"#e23b4e", sandals:"#f1c40f" }
};

function iconSvg(id, extra){
  return `<svg class="icon ${extra||""}" viewBox="0 0 24 24" aria-hidden="true"><use href="#icon-${id}"/></svg>`;
}

/* render one attribute cell (neutral content; engine adds .match/.miss) */
function renderCell(attrKey, value, lang){
  const T = I18N[lang];
  if (attrKey === "hair" || attrKey === "shoes"){
    const color = (COLOR_MAP[attrKey] && COLOR_MAP[attrKey][value]) || "#888";
    return `<span class="dot" style="background:${color}"></span><span class="v">${T.val[attrKey][value]}</span>`;
  }
  if (attrKey === "height")   return `${iconSvg("height_"+value)}<span class="v">${T.val.height[value]}</span>`;
  if (attrKey === "handed")   return `${iconSvg("hand_"+value)}<span class="v">${T.val.handed[value]}</span>`;
  if (attrKey === "weapon")   return `${iconSvg("weapon_"+value)}<span class="v">${T.val.weapon[value]}</span>`;
  if (attrKey === "hat" || attrKey === "glasses" || attrKey === "blood"){
    const on = value === true;
    return `${iconSvg(attrKey, on ? "" : "off")}<span class="v">${T.val.bool[value]}</span>`;
  }
  return `<span class="v">${value}</span>`;
}

if (typeof window !== "undefined"){ window.ICONS = { iconSvg, renderCell, COLOR_MAP }; }
