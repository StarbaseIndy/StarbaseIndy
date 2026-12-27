'use strict';

function parseSheetConfig(configText) {
  const config = JSON.parse(configText);
  if (!Array.isArray(config) || config.length !== 2 ||
      !['program', 'people'].every(name => config.some(item =>
        item && item.name === name && item.path === '../data' &&
        typeof item.key === 'string' && /^[\w-]+$/.test(item.key) &&
        Number.isSafeInteger(item.gid) && item.gid >= 0))) {
    throw new Error('Expected one program and one people sheet in util2/config.json, both with output path ../data.');
  }

  return config;
}

const generateData = (config, accessToken) =>
  require('konopas-tools/generateData.js').generateData(config, { source: 'sheets', accessToken });

module.exports = { generateData, parseSheetConfig };
