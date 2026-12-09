# Crop & Pesticide Finder

[Open the finder on GitHub Pages](https://danieham-97.github.io/MergerWhat-sOnYourSeed/)

Use the pesticide catalog to search U.S. registrations by crop or EPA use site, active ingredient, product name, or registration number. Compare up to four products, export results, and follow links to EPA label records. The foliar tab contains crop-specific Crop Protection Network efficacy ratings and regional trial evidence. The Extension research tab searches national and regional collections. The seed tab includes both editions of What’s on Your Seed? with direct registration lookups.

## Sources and coverage

- The pesticide catalog uses active registration numbers in the [EPA PPIS files](https://www.epa.gov/ingredients-used-pesticide-products/ppis-download-product-information-data). EPA APPRIL supplements these records. Current source dates appear above the catalog. See “Coverage, dates, and sources” in the tool for distributor provenance, missing use sites and federal scope.
- The [CPN fungicide efficacy tables](https://cropprotectionnetwork.org/fungicide-efficacy-tool) cover alfalfa, corn, soybean and wheat. [NDSU Pest Management](https://apps.extension.ndsu.edu/apps/pest-management/) provides additional regional guidance.
- The seed tab defaults to [Ben Bradford’s What’s on Your Seed? v2](https://github.com/bzbradford/whats-on-your-seed-v2/tree/de1bc91b9db68aafecc13c1342e1b567b84a1d8c), with its 876-registration snapshot. The [original seed tool](https://github.com/danieham-97/crop-protection-network/tree/e94dbd2b6d26f1090dda43448aaed3c786910bd4/seed-treatment-database) is available from the edition selector. Both seed editions retain their upstream data checks.
- The combined interface follows v2’s cream header, CPN green palette, Roboto Condensed headings, keyboard-accessible tabs and filter layout. The CPN logo is from the seed tool. The Roboto Condensed font license is in assets/RobotoCondensed-OFL.txt.

## Run and publish

Serve this directory with a static server, for example `python -m http.server 8000`, and open the local server in a current browser. GitHub Actions validates and publishes the site from main. Asset paths work under the repository’s project URL. Use “Download offline edition” in the footer for the single-file version.

Each push runs the browser filter regression tests against the packaged site before deployment. With Playwright and Chromium installed and the site served locally on port 8000, run `node tests/filters.cjs` to repeat those checks.

The general registration index and foliar tables are snapshots. Check the current product label for the crop, pest, application method and local restrictions.

## Finding the evidence

The catalog displays the matching EPA crop and pest wording, the number of records with no use site, and links to state regulators. Selecting a state shows its Section 24(c) special-local-need registrations. Use the checkbox to also search federal and distributor listings whose state status is unverified. The state selection is shared with foliar studies and Extension research.

In Foliar efficacy, select a crop and disease and compare linked formulations. Disease searches initially show published efficacy and not-recommended ratings. Use the checkbox to see unknown and unlisted entries. Selecting a state narrows products to reviewed studies covering that state. Include national ratings to broaden the results. A rating is attached only to its reviewed EPA registration and ingredient composition. The evidence table preserves the CPN rating and disease notes. A confirmed crop–pest link is limited to an identified page of a dated EPA label. A changed PDF reference invalidates the confirmation. Fields without a reviewed link remain unverified.

Extension research indexes the National IPM Database, USDA NIFA's land-grant and Extension directory, and regional Extension handbook chapters, and journal citations from Arthropod Management Tests, Weed Technology and Plant Health Progress via Crossref. Crop profiles and plans retain their years and geographic coverage. Citations show publication year; a state mentioned in a title is only a search aid. The reviewed studies collection includes location and field years. See each source report for methods, comparisons and limitations. State Extension links come from UF/IFAS and regulator contacts from NPIC. Search across the collections together or filter to one publisher group. The Extension Foundation’s [Cooperative Extension search](https://extension.org/search_gcse/) also searches participating land-grant websites for materials beyond the local index. County publications and unpublished trials have uneven coverage.

## Weekly refresh

The GitHub Actions refresh checks EPA, CPN foliar tables, and the national research collections on Wednesdays at 14:17 UTC. EPA file fingerprints and the last successful check are stored in data/epa-status.json. Source publication dates remain distinct from retrieval dates. A failed source check retains its previous published files. Large registration changes stop the EPA replacement. Review the workflow summary and upstream files before using the manual reviewed-change override. Published data and the downloadable offline edition use the same repository files.

The Pages deployment packages index.html, assets/, data/ and seed/. To run a full source check locally, install the requirements in scripts/requirements.txt, then run scripts/refresh_epa.py, scripts/foliar.py, scripts/extension.py, scripts/handbooks.py and scripts/trials.py with Python. The reviewed field studies, product crosswalks and exact label reviews are maintained in data/reviewed-evidence.json.
