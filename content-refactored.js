// REFACTORED VERSION - Clean, maintainable code with single-responsibility functions

// ============================================================================
// DOMAIN EXTRACTION
// ============================================================================

/**
 * Extracts the main domain from a URL, removing www and handling subdomains
 */
function extractMainDomain(url) {
  try {
    const urlObj = new URL(url);
    let domain = urlObj.hostname;

    // Remove www prefix
    if (domain.startsWith("www.")) {
      domain = domain.substring(4);
    }

    // Handle subdomains - keep only main domain and TLD
    const parts = domain.split(".");
    if (parts.length > 2) {
      // Handle country code TLDs (e.g., .co.uk)
      const hasCountryCode = parts[parts.length - 2].length <= 3 && parts[parts.length - 3].length > 3;
      domain = hasCountryCode ? parts.slice(-3).join(".") : parts.slice(-2).join(".");
    }

    return domain;
  } catch (error) {
    throw new Error("Invalid URL format");
  }
}

// ============================================================================
// ELEMENT COUNTING
// ============================================================================

/**
 * Checks if a link is internal (same domain or relative)
 */
function isInternalLink(linkHref, currentDomain) {
  if (linkHref.startsWith("/") || linkHref.startsWith("#")) {
    return true;
  }

  if (linkHref.startsWith("http")) {
    const linkDomain = new URL(linkHref).hostname;
    return linkDomain === currentDomain || linkDomain === "www." + currentDomain;
  }

  return false;
}

/**
 * Counts internal links on the page
 */
function countInternalLinks(domain) {
  const links = document.querySelectorAll("a");
  let count = 0;

  for (const link of links) {
    if (link.href && !link.href.startsWith("javascript:") && isInternalLink(link.href, domain)) {
      count++;
    }
  }

  return count;
}

/**
 * Counts visible images, excluding tracking pixels
 */
function countVisibleImages() {
  const images = document.querySelectorAll("img");
  let count = 0;

  for (const img of images) {
    const isVisible = img.src && img.offsetWidth > 0 && img.offsetHeight > 0;
    const isNotTracking = !img.src.includes("tracking") && !img.src.includes("analytics");

    if (isVisible && isNotTracking) {
      count++;
    }
  }

  return count;
}

/**
 * Counts forms on the page
 */
function countForms() {
  return document.querySelectorAll("form").length;
}

/**
 * Counts videos including embedded YouTube and Vimeo
 */
function countVideos() {
  return document.querySelectorAll("video, iframe[src*='youtube'], iframe[src*='vimeo']").length;
}

/**
 * Counts elements based on configuration
 */
function countPageElements(domain, config) {
  return {
    linkCount: config.countLinks ? countInternalLinks(domain) : 0,
    imageCount: config.countImages ? countVisibleImages() : 0,
    formCount: config.countForms ? countForms() : 0,
    videoCount: config.countVideos ? countVideos() : 0
  };
}

// ============================================================================
// TEXT ANALYSIS
// ============================================================================

/**
 * Analyzes text content on the page
 */
function analyzePageText() {
  const textContent = document.body.innerText || "";
  const words = textContent.split(/\s+/).filter(w => w.length > 0);

  return {
    wordCount: words.length,
    charCount: textContent.length
  };
}

// ============================================================================
// DATA COLLECTION
// ============================================================================

/**
 * Collects all page data in a structured format
 */
function collectPageData(config) {
  const url = window.location.href;

  if (!url) {
    throw new Error("No URL found");
  }

  const domain = extractMainDomain(url);
  const elementCounts = countPageElements(domain, config);
  const textStats = analyzePageText();

  return {
    url,
    domain,
    timestamp: new Date().toISOString(),
    ...elementCounts,
    ...textStats
  };
}

// ============================================================================
// STORAGE OPERATIONS
// ============================================================================

/**
 * Loads data from Chrome storage (promisified)
 */
function loadStorageData() {
  return new Promise((resolve, reject) => {
    chrome.storage.local.get(["visitHistory", "statistics"], (data) => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
      } else {
        resolve({
          visitHistory: data.visitHistory || [],
          statistics: data.statistics || { totalVisits: 0, domains: {} }
        });
      }
    });
  });
}

/**
 * Saves data to Chrome storage (promisified)
 */
function saveStorageData(visitHistory, statistics) {
  return new Promise((resolve, reject) => {
    chrome.storage.local.set({ visitHistory, statistics }, () => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
      } else {
        resolve();
      }
    });
  });
}

/**
 * Updates visit history with new visit data
 */
function updateVisitHistory(visitHistory, visitData) {
  const updatedHistory = [...visitHistory, visitData];

  // Limit to last 1000 visits
  return updatedHistory.length > 1000 ? updatedHistory.slice(-1000) : updatedHistory;
}

/**
 * Initializes domain statistics if not present
 */
function initializeDomainStats(domain, timestamp) {
  return {
    count: 0,
    firstVisit: timestamp,
    lastVisit: timestamp,
    totalLinks: 0,
    totalImages: 0,
    totalWords: 0,
    avgLinks: 0,
    avgImages: 0,
    avgWords: 0
  };
}

/**
 * Calculates average statistics for a domain
 */
function calculateAverages(domainStats) {
  return {
    avgLinks: Math.round(domainStats.totalLinks / domainStats.count),
    avgImages: Math.round(domainStats.totalImages / domainStats.count),
    avgWords: Math.round(domainStats.totalWords / domainStats.count)
  };
}

/**
 * Updates statistics for a specific domain
 */
function updateDomainStatistics(statistics, visitData) {
  const { domain, timestamp, linkCount, imageCount, wordCount } = visitData;

  // Initialize domain stats if needed
  if (!statistics.domains[domain]) {
    statistics.domains[domain] = initializeDomainStats(domain, timestamp);
  }

  // Update domain stats
  const domainStats = statistics.domains[domain];
  domainStats.count++;
  domainStats.lastVisit = timestamp;
  domainStats.totalLinks += linkCount;
  domainStats.totalImages += imageCount;
  domainStats.totalWords += wordCount;

  // Calculate averages
  Object.assign(domainStats, calculateAverages(domainStats));

  // Update total visits
  statistics.totalVisits++;

  return statistics;
}

// ============================================================================
// UI UPDATES
// ============================================================================

/**
 * Determines badge color based on visit count
 */
function getBadgeColor(totalVisits) {
  return totalVisits > 100 ? "#4CAF50" : "#2196F3";
}

/**
 * Creates tooltip text for the badge
 */
function createBadgeTooltip(visitData, domainVisitCount) {
  const { domain, linkCount, imageCount, wordCount } = visitData;
  return `Domain: ${domain}\nVisits: ${domainVisitCount}\nLinks: ${linkCount}\nImages: ${imageCount}\nWords: ${wordCount}`;
}

/**
 * Updates the UI badge with visit information
 */
function updateUIBadge(visitData, statistics, showTooltip) {
  const badge = document.getElementById("url-tracker-badge");

  if (!badge) {
    return;
  }

  badge.textContent = `Visit #${statistics.totalVisits}`;
  badge.style.backgroundColor = getBadgeColor(statistics.totalVisits);

  if (showTooltip) {
    const domainVisitCount = statistics.domains[visitData.domain].count;
    badge.title = createBadgeTooltip(visitData, domainVisitCount);
  }
}

// ============================================================================
// MAIN ORCHESTRATION
// ============================================================================

/**
 * Main function that orchestrates page data processing
 * This is now clean, readable, and easy to understand
 */
async function processPageDataAndUpdateUI(config) {
  try {
    // Step 1: Collect page data
    const visitData = collectPageData(config);

    // Step 2: Load existing data from storage
    const { visitHistory, statistics } = await loadStorageData();

    // Step 3: Update history and statistics
    const updatedHistory = updateVisitHistory(visitHistory, visitData);
    const updatedStatistics = updateDomainStatistics(statistics, visitData);

    // Step 4: Save updated data
    await saveStorageData(updatedHistory, updatedStatistics);

    // Step 5: Update UI
    updateUIBadge(visitData, updatedStatistics, config.showTooltip);

    return { success: true, data: visitData, errors: [] };
  } catch (error) {
    return { success: false, data: null, errors: [error.message] };
  }
}

// ============================================================================
// INITIALIZATION
// ============================================================================

/**
 * Initializes the extension on page load
 */
function initialize() {
  const config = {
    countLinks: true,
    countImages: true,
    countForms: true,
    countVideos: true,
    showTooltip: true
  };

  processPageDataAndUpdateUI(config);
}

// Run on page load
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initialize);
} else {
  initialize();
}
