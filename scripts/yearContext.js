const path = require('path');

function getYearContext() {
  // The entry point lives in the event's util2 directory, not beside this module.
  const utilDir = path.dirname(path.resolve(process.argv[1]));
  const yearDir = path.dirname(utilDir);
  const year = path.basename(yearDir);

  if (path.basename(utilDir) !== 'util2' || !/^\d{4}$/.test(year)) {
    throw new Error('Run this script through its entry point in <year>/util2.');
  }

  return { utilDir, yearDir, year };
}

module.exports = getYearContext;
