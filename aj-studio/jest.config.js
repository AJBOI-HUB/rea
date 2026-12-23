// Expo carries its own Babel preset, so look it up from there.
const preset = require.resolve("babel-preset-expo", {
  paths: [require.resolve("expo/package.json")],
});

module.exports = {
  testEnvironment: "node",
  testMatch: ["<rootDir>/tests/**/*.test.ts"],
  testPathIgnorePatterns: process.env.AJ_LIVE ? [] : ["/tests/live/"],
  transform: { "\\.[jt]sx?$": ["babel-jest", { presets: [preset] }] },
};
