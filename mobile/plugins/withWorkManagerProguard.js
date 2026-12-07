const fs = require("node:fs");
const path = require("node:path");
const { withDangerousMod } = require("expo/config-plugins");

const RULES = `
# Keep Room / WorkManager database implementations used by expo-background-task under R8
-keep class * extends androidx.room.RoomDatabase { *; }
-keep class androidx.work.impl.WorkDatabase_Impl { *; }
-keepclassmembers class * extends androidx.room.RoomDatabase {
    public <init>();
}
`;

module.exports = function withWorkManagerProguard(config) {
  return withDangerousMod(config, [
    "android",
    async (cfg) => {
      const proguardPath = path.join(
        cfg.modRequest.platformProjectRoot,
        "app",
        "proguard-rules.pro"
      );
      if (fs.existsSync(proguardPath)) {
        const current = fs.readFileSync(proguardPath, "utf8");
        if (!current.includes("androidx.work.impl.WorkDatabase_Impl")) {
          fs.writeFileSync(proguardPath, `${current.trimEnd()}\n${RULES}`, "utf8");
        }
      }
      return cfg;
    },
  ]);
};
