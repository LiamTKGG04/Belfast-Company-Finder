const API_BASE = "https://belfast-company-finder-api.liamgrantthomas04.workers.dev/api/search";
const form = document.getElementById("searchForm");
const button = document.getElementById("searchButton");
const statusBox = document.getElementById("status");
const resultsBox = document.getElementById("results");

form.addEventListener("submit", async event => {
  event.preventDefault();
  if (API_BASE.includes("PASTE_YOUR")) {
    statusBox.textContent = "Setup required: add your deployed Cloudflare Worker URL in public/app.js.";
    return;
  }
  const params = new URLSearchParams({
    location: document.getElementById("location").value.trim(),
    minYears: document.getElementById("minYears").value,
    minAge: document.getElementById("minAge").value,
    sic: document.getElementById("sic").value.trim()
  });
  button.disabled = true;
  button.textContent = "Searching…";
  resultsBox.innerHTML = "";
  statusBox.textContent = "Searching Companies House and checking active director records. This can take a while for broad searches.";
  try {
    const response = await fetch(`${API_BASE.replace(/\/$/, "")}/api/search?${params}`);
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
    statusBox.textContent = `Checked ${data.companiesChecked.toLocaleString()} companies from ${data.candidatesFound.toLocaleString()} search candidates. Found ${data.matches.length.toLocaleString()} matches.`;
    if (!data.matches.length) {
      resultsBox.innerHTML = `<div class="result"><p>No matching companies found. Try removing the SIC filter or adjusting the minimum age.</p></div>`;
    } else {
      resultsBox.innerHTML = data.matches.map(company => {
        const tag = company.ageMatch === "confirmed" ? "60+ indicated" : "Potential 60+";
        const tagClass = company.ageMatch === "potential" ? "tag potential" : "tag";
        const companyUrl = `https://find-and-update.company-information.service.gov.uk/company/${encodeURIComponent(company.companyNumber)}`;
        return `<article class="result">
          <div class="result-top"><div><h3>${escapeHtml(company.companyName)}</h3><p>Company number ${escapeHtml(company.companyNumber)}</p></div><span class="${tagClass}">${tag}</span></div>
          <div class="meta">
            <span>Incorporated: ${escapeHtml(company.incorporated)}</span>
            <span>Company age: ${company.companyAgeYears}+ years</span>
            <span>Active directors: 1</span>
            <span>SIC: ${escapeHtml((company.sicCodes || []).join(", ") || "Not listed")}</span>
            <a href="${companyUrl}" target="_blank" rel="noopener">Open Companies House record ↗</a>
          </div>
          <p>${escapeHtml(company.registeredOffice)}</p>
        </article>`;
      }).join("");
    }
    if (data.note) statusBox.textContent += ` ${data.note}`;
  } catch (error) {
    statusBox.textContent = `Search error: ${error.message}`;
  } finally {
    button.disabled = false;
    button.innerHTML = 'Search Companies House <span>→</span>';
  }
});

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js").catch(() => {}));
}
