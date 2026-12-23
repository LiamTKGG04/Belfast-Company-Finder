const BASE = "https://api.company-information.service.gov.uk";

function json(data, status = 200, origin = "*") {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "access-control-allow-origin": origin,
      "access-control-allow-methods": "GET, OPTIONS",
      "access-control-allow-headers": "Content-Type",
      "cache-control": "no-store"
    }
  });
}

function ageStatus(dob, minimumAge, now = new Date()) {
  if (!dob || !Number.isInteger(dob.year) || !Number.isInteger(dob.month)) return "unknown";
  const cutoffYear = now.getFullYear() - minimumAge;
  if (dob.year < cutoffYear) return "confirmed";
  if (dob.year > cutoffYear) return "under";
  if (dob.month < now.getMonth() + 1) return "confirmed";
  if (dob.month === now.getMonth() + 1) return "potential";
  return "under";
}

async function chGet(path, key) {
  const auth = btoa(`${key}:`);
  const response = await fetch(`${BASE}${path}`, {
    headers: { Authorization: `Basic ${auth}`, Accept: "application/json" }
  });
  if (response.status === 429) throw new Error("Companies House rate limit reached. Please wait a few minutes and try again.");
  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Companies House returned ${response.status}: ${body.slice(0, 240)}`);
  }
  return response.json();
}

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const allowed = env.APP_ORIGIN || "*";
    const corsOrigin = allowed === "*" || origin === allowed ? (allowed === "*" ? "*" : origin) : "null";

    if (request.method === "OPTIONS") {
      return new Response(null, {
        headers: {
          "access-control-allow-origin": corsOrigin,
          "access-control-allow-methods": "GET, OPTIONS",
          "access-control-allow-headers": "Content-Type"
        }
      });
    }
    if (corsOrigin === "null") return json({ error: "Origin not allowed." }, 403, "null");
    if (request.method !== "GET") return json({ error: "GET only." }, 405, corsOrigin);
    if (!env.CH_API_KEY) return json({ error: "Worker secret CH_API_KEY is not configured." }, 500, corsOrigin);

    const url = new URL(request.url);
    if (url.pathname !== "/api/search") return json({ error: "Not found." }, 404, corsOrigin);

    const location = (url.searchParams.get("location") || "Belfast").trim();
    const minAge = Math.max(0, Math.min(100, Number(url.searchParams.get("minAge") || 60)));
    const minYears = Math.max(0, Math.min(100, Number(url.searchParams.get("minYears") || 10)));
    const sicCodes = (url.searchParams.get("sic") || "").split(",").map(s => s.trim()).filter(Boolean);
    if (!location) return json({ error: "Location is required." }, 400, corsOrigin);
    if (sicCodes.some(code => !/^\d{5}$/.test(code))) return json({ error: "SIC codes must be five digits, comma-separated." }, 400, corsOrigin);

    const cutoff = new Date();
    cutoff.setFullYear(cutoff.getFullYear() - minYears);
    const incorporatedTo = cutoff.toISOString().slice(0, 10);

    try {
      const params = new URLSearchParams({
        location,
        company_status: "active",
        incorporated_to: incorporatedTo,
        size: "5000",
        start_index: "0"
      });
      if (sicCodes.length) params.set("sic_codes", sicCodes.join(","));

      const first = await chGet(`/advanced-search/companies?${params}`, env.CH_API_KEY);
      const companies = [...(first.items || [])];
      const total = Number(first.hits || companies.length);
      const max = Math.min(total, 10000);

      // Advanced search supports up to 10,000 results. Continue in pages of 5000.
      for (let start = 5000; start < max; start += 5000) {
        const pageParams = new URLSearchParams(params);
        pageParams.set("start_index", String(start));
        const page = await chGet(`/advanced-search/companies?${pageParams}`, env.CH_API_KEY);
        companies.push(...(page.items || []));
      }

      const matches = [];
      let checked = 0;

      for (const company of companies) {
        const created = company.date_of_creation;
        if (!created) continue;
        const yearsOld = (Date.now() - new Date(created + "T00:00:00Z").getTime()) / (365.2425 * 86400000);
        if (yearsOld < minYears) continue;

        // Advanced-search location is text-based; verify the returned registered-office fields.
        const addr = company.registered_office_address || {};
        const addressText = [
          addr.address_line_1, addr.address_line_2, addr.locality,
          addr.region, addr.postal_code, addr.country
        ].filter(Boolean).join(" ");
        if (!addressText.toLowerCase().includes(location.toLowerCase())) continue;

        // Active director register view excludes resigned directors and non-director roles.
        const officers = await chGet(
          `/company/${encodeURIComponent(company.company_number)}/officers?register_view=true&register_type=directors&items_per_page=100`,
          env.CH_API_KEY
        );
        checked++;
        const activeDirectors = (officers.items || []).filter(o =>
          o.officer_role === "director" && !o.resigned_on
        );

        if (activeDirectors.length !== 1) {
          await sleep(550);
          continue;
        }

        const status = ageStatus(activeDirectors[0].date_of_birth, minAge);
        if (status === "confirmed" || status === "potential") {
          matches.push({
            companyName: company.company_name,
            companyNumber: company.company_number,
            status: company.company_status,
            incorporated: created,
            companyAgeYears: Math.floor(yearsOld),
            registeredOffice: addressText,
            sicCodes: company.sic_codes || [],
            activeIndividualDirectorCount: 1,
            ageMatch: status
          });
        }
        await sleep(550);
      }

      return json({
        searchedAt: new Date().toISOString(),
        location,
        minimumDirectorAge: minAge,
        minimumCompanyAgeYears: minYears,
        candidatesFound: companies.length,
        companiesChecked: checked,
        matches,
        note: "Birth dates are month/year only. 'Potential' means the birth month is the current month and the exact day is not available."
      }, 200, corsOrigin);
    } catch (error) {
      return json({ error: error.message || "Search failed." }, 502, corsOrigin);
    }
  }
};
