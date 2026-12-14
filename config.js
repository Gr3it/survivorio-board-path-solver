const config = {
  current: "magic_ladder", // Change this to quickly switch between presets
  presets: {
    magic_ladder: {
      mainColor: "#c974d4", // violet empty tile (normal mode)
      partyColor: "#ea659c", // pink empty tile (party mode)
      targetTop: [82, 56, 45], // #52382D
      targetBottom: [87, 58, 43], // #573A2B
      targetDistance: 12,
      targetDelta: 30,
      // Reference points fitted on real screenshots: class averages (plain +
      // green-glow cells), then pushed apart for max margin so the 4 glowing
      // cells around the player also read correctly. Not raw tile colors.
      // "green" is the key the code uses for the blue/grey chest.
      colorSets: {
        normal: {
          red: [195, 102, 137],
          purple: [195, 102, 158],
          green: [131, 131, 172],
          empty: [199, 145, 190],
        },
        party: {
          red: [214, 92, 104],
          purple: [204, 91, 131],
          green: [166, 121, 128],
          empty: [234, 113, 149],
        },
      },
      characterAsset: "./Assets/king_autumn.png",
    },
    king_green: {
      mainColor: "#35c78c",
      partyColor: "#d8f20b",
      targetTop: [141, 93, 66],
      targetBottom: [140, 95, 64],
      targetDistance: 12,
      targetDelta: 30,
      colorSets: {
        normal: {
          red: [107, 151, 91],
          purple: [97, 150, 126],
          green: [67, 173, 115],
          empty: [56, 198, 136],
        },
        party: {
          red: [202, 179, 19],
          purple: [193, 178, 50],
          green: [163, 202, 41],
          empty: [215, 243, 10],
        },
      },
      characterAsset: "./Assets/King_Autumn.png",
    },
  },
};

const {
  mainColor,
  partyColor,
  targetTop,
  targetBottom,
  targetDistance,
  targetDelta,
  colorSets,
  characterAsset,
} = config.presets[config.current];
