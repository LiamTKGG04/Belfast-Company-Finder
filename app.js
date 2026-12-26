
const API_BASE =
  "https://belfast-company-finder-api.liamgrantthomas04.workers.dev";

const form = document.getElementById("searchForm");
const button = document.getElementById("searchButton");
const statusBox = document.getElementById("status");
const resultsBox = document.getElementById("results");

form.addEventListener("submit", async (event) => {
  event.preventDefault();

  const params = new URLSearchParams({
    location: document.getElementById("location").value.trim(),
    minYears: document.getElementById("minYears").value,
    minAge: document.getElementById("minAge").value,
    sic: document.getElementById("sic").value.trim()
  });

  button.disabled = true;
  button.textContent = "Searching...";
  resultsBox.innerHTML = "";
  statusBox.textContent =
    "Connecting to Companies House. Please wait...";

  try {
    const response = await fetch(
      `${API_BASE}/api/search?${params.toString()}`,
      {
        method: "GET",
        headers: {
          "Accept": "application/json"
        }
      }
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || `Server error: ${response.status}`);
    }

    if (!Array.isArray(data.matches)) {
      throw new Error("Unexpected response from the search server.");
    }

    statusBox.textContent =
      `Checked ${data.companiesChecked ?? 0} companies. ` +
      `Found ${data.matches.length} matching companies.`;

    if (data.matches.length === 0) {
      resultsBox.innerHTML = `
        <div class="result">
          <h3>No matching companies found</h3>
          <p>Try changing your filters or removing the SIC code restriction.</p>
        </div>`;
    } else {
      resultsBox.innerHTML = data.matches.map(company => {
        const confirmed = company.ageMatch === "confirmed";
        const tag = confirmed
          ? "60+ confirmed by birth month"
          : company.ageMatch === "potential"
            ? "Potential 60+ match"
            : "Age unconfirmed";

        const tagClass = confirmed ? "tag" : "tag potential";

        const companyUrl =
          "https://find-and-update.company-information.service.gov.uk/company/" +
          encodeURIComponent(company.companyNumber);

        return `
          <article class="result">
            <div class="result-top">
              <div>
                <h3>${escapeHtml(company.companyName)}</h3>
                <p>Company number ${escapeHtml(company.companyNumber)}</p>
              </div>
              <span class="${tagClass}">${tag}</span>
            </div>

            <div class="meta">
              <span>Incorporated: ${escapeHtml(company.incorporated)}</span>
              <span>Company age: ${escapeHtml(company.companyAgeYears)} years</span>
              <span>Active directors: 1</span>
              <span>SIC: ${escapeHtml((company.sicCodes || []).join(", ") || "Not listed")}</span>
              <a href="${companyUrl}" target="_blank" rel="noopener noreferrer">
                Open Companies House record ↗
              </a>
            </div>

            <p>${escapeHtml(company.registeredOffice)}</p>
          </article>`;
      }).join("");
    }

    if (data.note) {
      statusBox.textContent += " " + data.note;
    }

    if (data.complete === false) {
      statusBox.textContent +=
        " WARNING: This is a partial search. More results may exist.";
    }

  } catch (error) {
    console.error("Company search failed:", error);

    statusBox.textContent =
      "Search error: " + error.message;

    resultsBox.innerHTML = `
      <div class="result">
        <h3>Search unsuccessful</h3>
        <p>${escapeHtml(error.message)}</p>
        <p>Please check your connection and try again.</p>
      </div>`;
  } finally {
    button.disabled = false;
    button.innerHTML =
      'Search Companies House <span>→</span>';
  }
});

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(error => {
      console.warn("Service worker registration failed:", error);
    });
  });
}
