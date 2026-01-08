// Load and display statistics
chrome.storage.local.get(['statistics'], function(data) {
  const stats = data.statistics || { totalVisits: 0, domains: {} };
  const uniqueDomains = Object.keys(stats.domains).length;

  document.getElementById('total-visits').textContent = `Total Visits: ${stats.totalVisits}`;
  document.getElementById('unique-domains').textContent = `Unique Domains: ${uniqueDomains}`;
});
