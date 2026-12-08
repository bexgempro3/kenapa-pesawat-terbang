export const WIDTH = 720;
export const HEIGHT = 1280;
export const FPS = 24;
export const LEAD_IN = 0.35;

export const PALETTE = {
  skyTop: "#C9D9E6",
  skyMid: "#DCE6EE",
  skyHorizon: "#F2EAE0",
  slateDark: "#1D2C3A",
  chamberBg: "#1F3040",
  chamberGrid: "#32495E",
  paperCream: "#F4EFE6",
  paperWarm: "#ECE4D6",
  cloudShadow: "#C7D3DC",
  cloudFar: "#E8EFF4",
  aluminum: "#E6DFD3",
  aluminumDark: "#CFC6B8",
  birchWood: "#D8C39E",
  birchDark: "#B59A70",
  vermilion: "#C84B31",
  highPressure: "#D45532",
  lowPressure: "#2A7B9B",
  lowPressureLight: "#4EA1BE",
  brass: "#B8924A",
  brassBright: "#D4B36A",
  exhaustAmber: "#E08A45",
  runwaySlate: "#42515E",
  runwayMark: "#F3EDE2",
  inkDark: "#182532",
  inkLight: "#FAF6EE",
  rubberTire: "#263038",
};

// Shared metric diorama stage coordinates (1 unit = 1m)
export const STAGE = {
  groundY: -1.65,
  wheelRadius: 0.115,
  airfoilCenterY: 0.38,
  airfoilChord: 3.15,
  aircraftLength: 3.65,
  z: {
    skyBackdrop: -6.8,
    farClouds: -4.7,
    midClouds: -2.9,
    chamberBack: -2.35,
    chamberFrame: -1.15,
    runwayBack: -0.55,
    hero: 0.0,
    airflowFront: 0.42,
    fgClouds: 1.65,
    louvers: 2.35,
  },
};

export function groundY(/* x, z */) {
  return STAGE.groundY;
}
