/**
 * Campinly'ye özgü kamp ikonları. 24x24 ızgara, 1.75 çizgi, yuvarlak uç.
 * Hem React (components/icons/camp-icons.tsx) hem harita pinleri (canvas Path2D) aynı veriyi kullanır.
 */
function circle(cx: number, cy: number, r: number) {
  return `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`
}

export const ICON_PATHS = {
  // Damla + parlama
  water: ["M12 3.2c3.3 3.9 5.9 6.9 5.9 10.3a5.9 5.9 0 0 1-11.8 0c0-3.4 2.6-6.4 5.9-10.3z", "M9.3 14.3a2.9 2.9 0 0 0 2.3 2.5"],
  // Fiş
  electricity: ["M9 3v4M15 3v4", "M6.5 7h11v3.6a5.5 5.5 0 0 1-11 0V7z", "M12 16.1V21"],
  // Duş başlığı + damlalar
  shower: ["M4.5 11.5a7.5 7.5 0 0 1 15 0z", "M12 4V2.5", "M8 15.2v1.6M12 15.2v3.3M16 15.2v1.6M10 19.8v.7M14 19.8v.7"],
  // Klozet
  toilet: ["M8 3h8v5.5H8z", "M5.5 11h13c0 4.2-2.6 6.5-6.5 6.5S5.5 15.2 5.5 11z", "M10.2 17.5 9.5 21h5l-.7-3.5"],
  // Pati
  pets: [
    "M12 20.5c-2.7 0-5.2-1.6-5.2-3.9 0-2.4 2.5-4.7 5.2-4.7s5.2 2.3 5.2 4.7c0 2.3-2.5 3.9-5.2 3.9z",
    circle(5.2, 9.8, 1.5),
    circle(9.2, 5.6, 1.6),
    circle(14.8, 5.6, 1.6),
    circle(18.8, 9.8, 1.5),
  ],
  // Dalga + güneş
  nearSea: ["M3 14c1.5-1.6 3-1.6 4.5 0s3 1.6 4.5 0 3-1.6 4.5 0 3 1.6 4.5 0", "M3 19c1.5-1.6 3-1.6 4.5 0s3 1.6 4.5 0 3-1.6 4.5 0 3 1.6 4.5 0", circle(16.5, 6.5, 2.3)],
  // Çam
  forested: ["M12 2.8 7.6 9h2.7L6.4 14h3.1L5.2 19h13.6l-4.3-5h3.1l-3.9-5h2.7z", "M12 19v2.4"],
  // Çadır
  tent: ["M12 4.5 3 19.5h18z", "M12 11.6 8.7 19.5M12 11.6l3.3 7.9", "M2 19.5h20"],
  // Karavan
  caravan: [
    "M4.5 7.2h10.8a4.7 4.7 0 0 1 4.7 4.7v4.1H4.5A1.5 1.5 0 0 1 3 14.5V8.7a1.5 1.5 0 0 1 1.5-1.5z",
    "M6.8 10h3.6v2.7H6.8z",
    "M20 16h2.5",
    circle(12.8, 17, 2.1),
  ],
  // Etiket
  fee: ["M3.5 11.6V5A1.5 1.5 0 0 1 5 3.5h6.6l9 9a1.5 1.5 0 0 1 0 2.1l-6.4 6.4a1.5 1.5 0 0 1-2.1 0z", circle(8.2, 8.5, 1.1)],
  // Etiket + sıfır
  free: ["M3.5 11.6V5A1.5 1.5 0 0 1 5 3.5h6.6l9 9a1.5 1.5 0 0 1 0 2.1l-6.4 6.4a1.5 1.5 0 0 1-2.1 0z", circle(8.2, 8.5, 1.1), "M13.4 11.9a1.5 2.2 0 1 0 0 4.4 1.5 2.2 0 1 0 0-4.4z"],
  // Konum işareti (koordinat)
  crosshair: ["M12 3v5M12 16v5M3 12h5M16 12h5", circle(12, 12, 2.2)],
} as const

export type IconName = keyof typeof ICON_PATHS
