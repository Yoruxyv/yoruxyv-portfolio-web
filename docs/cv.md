# Replacing the portfolio CV

The only source is the reviewed English PDF in `portfolio/public/documents/Hans-Valerie-CV.pdf`. The [site paths](../portfolio/src/seo/site.ts) define `cvPath` and derive the download filename. All three About sections use this URL under the configured site base. Astro copies the file as a static asset. The two native links leave viewing to the browser or request a download. There is no PDF viewer bundle, preload, build-time injection or publication switch.

## Before replacing the PDF

1. Keep editable documents and working exports outside the checkout. Export a text PDF with embedded fonts, a descriptive title and document language. Prefer a tagged export with a checked reading order. Use the existing layout unless a design change has been approved.
2. Review the visible content, contacts, location, dated statements, organizations and every link. Inspect document properties, hidden material, actions and attachments privately. Remove unneeded properties and embedded data in a separate candidate. Compare its rendering, selected text and link destinations with the intended original.
3. Replace just the static PDF. Use a single self-contained export up to 128 KiB. Avoid scripts, forms, layers, incremental saves, encryption and embedded files. The document check accepts a title as the sole information property and plain mail addresses or HTTPS for external actions.
4. Run the checks below. Test View CV and Download CV on each localized page. Check focus, text selection, zoom, reading order and external links. Automated checks cannot certify accessibility, safety or consent.
5. Obtain the owner's explicit approval of the exact checked file **before** staging, committing or distributing it. A changed file needs a new review. The public URL follows site indexing settings and can be indexed when enabled. Public Git history and previously distributed copies can survive replacement. Follow the existing protected release process.

## Local and hosted checks

Use the existing Node setup. For the document check only, activate an isolated Python environment, then run the following commands from the repository root.

```sh
python -m pip install --require-hashes --only-binary=:all: --no-deps -r portfolio/scripts/media/requirements-cv.txt
cd portfolio
python -B -m unittest discover -s tests/cv
cd ..
npm run cv:check
npm run quality:build
```

The [CI job](../.github/workflows/verify.yml) installs the pinned parser in a temporary environment. It checks the entire repository for extra tracked PDFs and editable Word documents. [Document checks](../portfolio/scripts/media/check_cv.py) inspect structure, permitted actions, language, title, text and explicit invisible text modes. Missing tags produce a review notice. A visible text layer alone cannot establish correct reading order.

The [asset checks](../portfolio/src/profile/cv.ts) compare the source and built bytes and check the localized native links. The live build computes its own SHA-256 using those bytes. The release verifies that digest, one PDF in the package, the page digests and the delivered file at staging and production. The stable URL uses `application/pdf` with revalidation on every reuse. The digest is evidence, never a value to edit by hand. The repository and build contain no dependency on a maintainer's desktop.

[Portfolio Studio](../studio/README.md) can inspect the approved public CV locally. Any proposed replacement remains a local preview. Keep private source documents outside the repository. A future replacement workflow must validate a staged candidate, preserve a recoverable copy of the approved PDF outside the checkout, replace it atomically and restore the prior file on failure. The publication checks above still apply.
