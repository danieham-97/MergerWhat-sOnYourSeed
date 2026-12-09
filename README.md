# Crop & Pesticide Finder

[Open the finder on GitHub Pages](https://danieham-97.github.io/MergerWhat-sOnYourSeed/)

Use the pesticide catalog to search U.S. registrations by crop or EPA use site, active ingredient, product name, or registration number. Compare up to four products, export results, and follow links to EPA label records. The foliar tab contains crop-specific Crop Protection Network efficacy ratings and links to NDSU regional resources. The seed tab includes both editions of What’s on Your Seed? with direct registration lookups.

## Sources and coverage

- The pesticide catalog contains 58,823 unique active registration numbers in the included [EPA PPIS files](https://www.epa.gov/ingredients-used-pesticide-products/ppis-download-product-information-data) dated December 7, 2026. EPA APPRIL supplements these records. The workbook carries September 21, 2026 creation metadata. See “Coverage, dates, and sources” in the tool for distributor provenance, missing use sites and federal scope.
- The [CPN fungicide efficacy tables](https://cropprotectionnetwork.org/fungicide-efficacy-tool) cover alfalfa, corn, soybean and wheat. [NDSU Pest Management](https://apps.extension.ndsu.edu/apps/pest-management/) provides additional regional guidance.
- The seed tab defaults to [Ben Bradford’s What’s on Your Seed? v2](https://github.com/bzbradford/whats-on-your-seed-v2/tree/de1bc91b9db68aafecc13c1342e1b567b84a1d8c), with its 876-registration snapshot. The [original seed tool](https://github.com/danieham-97/crop-protection-network/tree/e94dbd2b6d26f1090dda43448aaed3c786910bd4/seed-treatment-database) is available from the edition selector. Both seed editions retain their upstream data checks.
- The combined interface follows v2’s cream header, CPN green palette, Roboto Condensed headings, keyboard-accessible tabs and filter layout. The CPN logo is from the seed tool. The Roboto Condensed font license is in assets/RobotoCondensed-OFL.txt.

## Run and publish

Serve this directory with a static server, for example `python -m http.server 8000`, and open the local server in a current browser. GitHub Pages publishes the root of the main branch. Asset paths work under the repository’s project URL. Use “Download offline edition” in the footer for the single-file version.

The general registration index and foliar tables are snapshots. Check the current product label for the crop, pest, application method and local restrictions.
