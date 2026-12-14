// Expo SDK 52+ detecta automáticamente el monorepo (workspaces de npm).
const { getDefaultConfig } = require('expo/metro-config');

module.exports = getDefaultConfig(__dirname);
