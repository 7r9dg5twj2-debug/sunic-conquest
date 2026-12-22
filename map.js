// Sonic-inspirierte Zonen-Karte (4 Kontinente, 16 Zonen – symmetrische Nachbarn)
const CONTINENTS = {
  greenhill: { name: "Green Hill Block", bonus: 3, color: "#2ecc71", box: { x: 45, y: 72, w: 280, h: 255, labelX: 185, labelY: 64 } },
  chemical:  { name: "Chemical Block",   bonus: 3, color: "#c084fc", box: { x: 265, y: 188, w: 280, h: 255, labelX: 405, labelY: 180 } },
  icecap:    { name: "Ice Cap Block",    bonus: 4, color: "#38bdf8", box: { x: 105, y: 365, w: 695, h: 165, labelX: 450, labelY: 545 } },
  sky:       { name: "Sky Sanctuary",    bonus: 4, color: "#facc15", box: { x: 500, y: 65, w: 410, h: 285, labelX: 705, labelY: 56 } }
};

const TERRITORIES = [
  { id: "gh_palms",     name: "Palmenküste",    continent: "greenhill", x: 140, y: 150, r: 44, neighbors: ["gh_loop", "gh_bridge", "gh_waterfall", "ch_vats"] },
  { id: "gh_loop",      name: "Looping-Tal",    continent: "greenhill", x: 255, y: 125, r: 42, neighbors: ["gh_palms", "gh_bridge", "sky_altar"] },
  { id: "gh_bridge",    name: "Sprungbrücke",   continent: "greenhill", x: 210, y: 245, r: 44, neighbors: ["gh_palms", "gh_loop", "gh_waterfall", "ch_vats", "ch_pipes"] },
  { id: "gh_waterfall", name: "Wasserfall",     continent: "greenhill", x: 115, y: 270, r: 40, neighbors: ["gh_palms", "gh_bridge", "ic_glacier"] },

  { id: "ch_vats",      name: "Reagenz-Becken", continent: "chemical",  x: 340, y: 240, r: 44, neighbors: ["gh_palms", "gh_bridge", "ch_pipes", "ch_lab", "sky_altar"] },
  { id: "ch_pipes",     name: "Rohrnetz",       continent: "chemical",  x: 315, y: 365, r: 44, neighbors: ["gh_bridge", "ch_vats", "ch_core", "ic_glacier"] },
  { id: "ch_core",      name: "Mega-Turbine",   continent: "chemical",  x: 455, y: 390, r: 44, neighbors: ["ch_pipes", "ch_lab", "ic_fjord", "ic_peak"] },
  { id: "ch_lab",       name: "Labor-Turm",     continent: "chemical",  x: 485, y: 265, r: 42, neighbors: ["ch_vats", "ch_core", "sky_spire", "sky_citadel"] },

  { id: "ic_glacier",   name: "Gletscherhang",  continent: "icecap",    x: 165, y: 425, r: 44, neighbors: ["gh_waterfall", "ch_pipes", "ic_fjord"] },
  { id: "ic_fjord",     name: "Kristallfjord",  continent: "icecap",    x: 315, y: 475, r: 42, neighbors: ["ic_glacier", "ch_core", "ic_peak", "ic_cave"] },
  { id: "ic_peak",      name: "Eisgipfel",      continent: "icecap",    x: 590, y: 465, r: 44, neighbors: ["ic_fjord", "ch_core", "ic_cave", "sky_dock"] },
  { id: "ic_cave",      name: "Frosthöhle",     continent: "icecap",    x: 735, y: 420, r: 42, neighbors: ["ic_fjord", "ic_peak", "sky_dock"] },

  { id: "sky_altar",    name: "Emerald-Altar",  continent: "sky",       x: 560, y: 120, r: 44, neighbors: ["gh_loop", "ch_vats", "sky_spire", "sky_citadel"] },
  { id: "sky_spire",    name: "Wolken-Turm",    continent: "sky",       x: 715, y: 145, r: 44, neighbors: ["sky_altar", "ch_lab", "sky_dock", "sky_citadel"] },
  { id: "sky_dock",     name: "Luftschiff-Kai", continent: "sky",       x: 840, y: 270, r: 44, neighbors: ["sky_spire", "ic_peak", "ic_cave", "sky_citadel"] },
  { id: "sky_citadel",  name: "Kern-Zitadelle", continent: "sky",       x: 675, y: 295, r: 44, neighbors: ["sky_altar", "sky_spire", "sky_dock", "ch_lab"] }
];
