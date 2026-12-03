const VARIANTS = {
  development: { id: "dev", label: "Dev" },
  preview: { id: "preview", label: "Preview" },
  production: { id: null, label: null },
};

const variant =
  VARIANTS[process.env.APP_VARIANT ?? "production"] ?? VARIANTS.production;

const REQUIRED_ANDROID_PERMISSIONS = [
  "android.permission.FOREGROUND_SERVICE",
  "android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK",
  "android.permission.WAKE_LOCK",
  "android.permission.POST_NOTIFICATIONS",
];

module.exports = ({ config }) => ({
  ...config,
  name: variant.id ? `${config.name} (${variant.label})` : config.name,
  scheme: variant.id ? `${config.scheme}-${variant.id}` : config.scheme,
  ios: {
    ...config.ios,
    bundleIdentifier: variant.id
      ? `${config.ios?.bundleIdentifier}.${variant.id}`
      : config.ios?.bundleIdentifier,
    infoPlist: {
      ...(config.ios?.infoPlist ?? {}),
      UIBackgroundModes: Array.from(
        new Set([...(config.ios?.infoPlist?.UIBackgroundModes ?? []), "audio"]),
      ),
    },
  },
  android: {
    ...config.android,
    package: variant.id
      ? `${config.android?.package}.${variant.id}`
      : config.android?.package,
    permissions: Array.from(
      new Set([
        ...(config.android?.permissions ?? []),
        ...REQUIRED_ANDROID_PERMISSIONS,
      ]),
    ),
  },
});
