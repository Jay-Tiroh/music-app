const VARIANTS = {
  development: { id: 'dev', label: 'Dev' },
  preview: { id: 'preview', label: 'Preview' },
  production: { id: null, label: null },
};

const variant =
  VARIANTS[process.env.APP_VARIANT ?? 'production'] ?? VARIANTS.production;

module.exports = ({ config }) => ({
  ...config,
  name: variant.id ? `${config.name} (${variant.label})` : config.name,
  scheme: variant.id ? `${config.scheme}-${variant.id}` : config.scheme,
  ios: {
    ...config.ios,
    bundleIdentifier: variant.id
      ? `${config.ios?.bundleIdentifier}.${variant.id}`
      : config.ios?.bundleIdentifier,
  },
  android: {
    ...config.android,
    package: variant.id
      ? `${config.android?.package}.${variant.id}`
      : config.android?.package,
  },
});
