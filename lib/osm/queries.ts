/** Overpass sorguları (PLAN §3). nearSea/forested için kamp kümesi `.c` etrafında toplu sorgular. */

const TR_AREA = `area["ISO3166-1"="TR"]["admin_level"="2"]->.tr;`
const CAMPS = `(
  nwr["tourism"="camp_site"](area.tr);
  nwr["tourism"="caravan_site"](area.tr);
)->.c;`

export const COAST_RADIUS_M = 1000
export const FOREST_RADIUS_M = 200

export const CAMPS_QUERY = `[out:json][timeout:300];
${TR_AREA}
${CAMPS}
.c out center tags meta;`

/** Kamp alanlarının 1 km çevresindeki kıyı çizgisi parçaları. */
export const COAST_QUERY = `[out:json][timeout:600];
${TR_AREA}
${CAMPS}
way(around.c:${COAST_RADIUS_M})["natural"="coastline"];
out geom;`

/** Kamp alanlarının 200 m çevresindeki orman poligonları (landuse=forest). */
export const FOREST_QUERY = `[out:json][timeout:600];
${TR_AREA}
${CAMPS}
nwr(around.c:${FOREST_RADIUS_M})["landuse"="forest"];
out geom;`

/** ... ve doğal ağaçlık (natural=wood). İki sorguya bölünmesi Overpass yükünü azaltır. */
export const WOOD_QUERY = `[out:json][timeout:600];
${TR_AREA}
${CAMPS}
nwr(around.c:${FOREST_RADIUS_M})["natural"="wood"];
out geom;`

export const CACHE_FILES = {
  camps: "osm-camps.json",
  coast: "osm-coast.json",
  forest: "osm-forest.json",
  wood: "osm-wood.json",
} as const
