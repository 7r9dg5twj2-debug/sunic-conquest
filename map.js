// Sonic-inspirierte Zonen-Karte (4 Blöcke, 16 Zonen – ideal für flotte Partien auf Mac & iPad)
const CONTINENTS = {
  greenhill: { name: "Green Hill Block", bonus: 3, color: "#2ecc71" },
  chemical:  { name: "Chemical Block",   bonus: 3, color: "#9b59b6" },
  icecap:    { name: "Ice Cap Block",    bonus: 4, color: "#3498db" },
  sky:       { name: "Sky Sanctuary",    bonus: 4, color: "#f1c40f" }
};

const TERRITORIES = [
  // Green Hill Block (4)
  { id: "gh_palms",   name: "Palmenküste",   continent: "greenhill", x: 140, y: 150, r: 44, neighbors: ["gh_loop", "gh_bridge", "ch_vats"] },
  { id: "gh_loop",    name: "Looping-Tal",   continent: "greenhill", x: 255, y: 125, r: 42, neighbors: ["gh_palms", "gh_bridge", "sky_altar"] },
  { id: "gh_bridge",  name: "Sprungbrücke",  continent: "greenhill", x: 210, y: 245, r: 44, neighbors: ["gh_palms", "gh_loop", "ch_vats", "ch_pipes"] },
  { id: "gh_waterfall",name:"Wasserfall",    continent: "greenhill", x: 115, y: 270, r: 40, neighbors: ["gh_palms", "gh_bridge", "ic_glacier"] },

  // Chemical Block (4)
  { id: "ch_vats",    name: "Reagenz-Becken",continent: "chemical",  x: 340, y: 240, r: 44, neighbors: ["gh_palms", "gh_bridge", "ch_pipes", "sky_altar"] },
  { id: "ch_pipes",   name: "Rohrnetz",      continent: "chemical",  x: 315, y: 365, r: 44, neighbors: ["gh_bridge", "ch_vats", "ch_core", "ic_glacier"] },
  { id: "ch_core",    name: "Mega-Turbine",  continent: "chemical",  x: 455, y: 390, r: 44, neighbors: ["ch_pipes", "ch_lab", "ic_fjord"] },
  { id: "ch_lab",     name: "Labor-Turm",    continent: "chemical",  x: 485, y: 265, r: 42, neighbors: ["ch_vats", "ch_core", "sky_spire"] },

  // Ice Cap Block (4)
  { id: "ic_glacier", name: "Gletscherhang", continent: "icecap",    x: 165, y: 425, r: 44, neighbors: ["gh_waterfall", "ch_pipes", "ic_fjord"] },
  { id: "ic_fjord",   name: "Kristallfjord", continent: "icecap",    x: 315, y: 475, r: 42, neighbors: ["ic_glacier", "ch_core", "ic_peak"] },
  { id: "ic_peak",    name: "Eisgipfel",     continent: "icecap",    x: 590, y: 465, r: 44, neighbors: ["ic_fjord", "ch_core", "sky_dock"] },
  { id: "ic_cave",    name: "Frosthöhle",    continent: "icecap",    x: 735, y: 420, r: 42, neighbors: ["ic_peak", "sky_dock"] },

  // Sky Sanctuary Block (4)
  { id: "sky_altar",  name: "Emerald-Altar", continent: "sky",       x: 560, y: 120, r: 44, neighbors: ["gh_loop", "ch_vats", "sky_spire"] },
  { id: "sky_spire",  name: "Wolken-Turm",   continent: "sky",       x: 715, y: 145, r: 44, neighbors: ["sky_altar", "ch_lab", "sky_dock"] },
  { id: "sky_dock",   name: "Luftschiff-Kai",continent: "sky",       x: 840, y: 270, r: 44, neighbors: ["sky_spire", "ic_peak", "ic_cave"] },
  { id: "sky_citadel",name: "Kern-Zitadelle",continent: "sky",       x: 675, y: 295, r: 44, neighbors: ["sky_altar", "sky_spire", "sky_dock", "ch_lab"] }
];
