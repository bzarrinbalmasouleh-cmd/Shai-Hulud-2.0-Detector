const fs = require('fs');
const path = require('path');
const https = require('https');

const CSV_URL = 'https://raw.githubusercontent.com/wiz-sec-public/wiz-research-iocs/refs/heads/main/reports/shai-hulud-2-packages.csv';
const DB_PATH = path.join(__dirname, '../compromised-packages.json');

function fetchCsv(url) {
  return new Promise((resolve, reject) => {
    https.get(url, (res) => {
      let data = '';
      res.on('data', (chunk) => data += chunk);
      res.on('end', () => resolve(data));
      res.on('error', reject);
    });
  });
}

function parseCsv(csv) {
  const lines = csv.split('\n');
  const packages = new Map();

  // Skip header
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;

    // Simple CSV parse - assuming no commas in package names
    const parts = line.split(',');
    if (parts.length < 2) continue;

    const name = parts[0].trim();
    const versionStr = parts.slice(1).join(',').trim(); // Join back in case of extra commas

    // Parse versions: "= 1.2.3 || = 1.2.4" -> ["1.2.3", "1.2.4"]
    const versions = versionStr
      .split('||')
      .map(v => v.trim().replace(/^=\s*/, ''))
      .filter(v => v);

    if (packages.has(name)) {
      const existing = packages.get(name);
      packages.set(name, [...new Set([...existing, ...versions])]);
    } else {
      packages.set(name, versions);
    }
  }
  return packages;
}

async function main() {
  try {
    console.log('Fetching CSV from Wiz Research...');
    const csv = await fetchCsv(CSV_URL);
    
    console.log('Parsing CSV...');
    const wizPackages = parseCsv(csv);
    console.log(`Found ${wizPackages.size} packages in CSV.`);

    console.log('Reading existing database...');
    const db = require(DB_PATH);
    
    let updatedCount = 0;
    let newCount = 0;

    // Create a map of existing packages for faster lookup
    const existingPackageMap = new Map();
    db.packages.forEach(p => existingPackageMap.set(p.name, p));

    for (const [name, versions] of wizPackages) {
      if (existingPackageMap.has(name)) {
        const pkg = existingPackageMap.get(name);
        // Update versions if currently "*" or different
        if (pkg.affectedVersions.includes('*') || pkg.affectedVersions.length !== versions.length) {
          pkg.affectedVersions = versions;
          updatedCount++;
        }
      } else {
        // Add new package
        db.packages.push({
          name,
          severity: 'critical', // Default to critical for this campaign
          affectedVersions: versions
        });
        newCount++;
      }
    }

    // Update metadata
    db.lastUpdated = new Date().toISOString();
    db.stats.totalUniquePackages = db.packages.length;
    
    // Recalculate org stats
    const orgStats = {};
    db.packages.forEach(p => {
      if (p.name.startsWith('@')) {
        const org = p.name.split('/')[0].substring(1);
        orgStats[org] = (orgStats[org] || 0) + 1;
      } else {
        orgStats['other'] = (orgStats['other'] || 0) + 1;
      }
    });
    db.stats.byOrganization = orgStats;

    console.log('Writing updated database...');
    fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2));
    
    console.log('Done!');
    console.log(`Updated ${updatedCount} packages.`);
    console.log(`Added ${newCount} new packages.`);
    console.log(`Total packages: ${db.packages.length}`);

  } catch (error) {
    console.error('Error:', error);
    process.exit(1);
  }
}

main();
