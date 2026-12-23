const { withAppBuildGradle } = require("expo/config-plugins");

const SPLITS = `
    // One APK per processor type keeps the download small.
    splits {
        abi {
            enable true
            reset()
            include(*(findProperty("reactNativeArchitectures") ?: "arm64-v8a").split(","))
            universalApk false
        }
    }
`;

module.exports = (config) =>
  withAppBuildGradle(config, (gradle) => {
    if (!gradle.modResults.contents.includes("splits {")) {
      gradle.modResults.contents = gradle.modResults.contents.replace(
        /^android \{\n/m,
        (match) => match + SPLITS,
      );
    }
    return gradle;
  });
