"""Regression tests for the shared public website experience.

These checks keep the core pages consistent and catch common accessibility and
responsive-layout regressions without depending on an external browser service.
"""
from __future__ import annotations

import json
import re
import unittest
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT / "public"
CORE_PAGES = (
    "index.html",
    "software/index.html",
    "software/paketscope.html",
    "software/sorot.html",
    "launcher/index.html",
)


class PageAudit(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.html_lang = ""
        self.meta: dict[str, str] = {}
        self.canonicals: list[str] = []
        self.stylesheets: list[str] = []
        self.ids: list[str] = []
        self.h1_count = 0
        self.skip_links: list[str] = []
        self.inline_scripts = 0
        self.inline_styles = 0
        self.inline_event_handlers: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        values = dict(attrs)
        if tag == "html":
            self.html_lang = values.get("lang", "") or ""
        if tag == "meta":
            name = values.get("name", "")
            if name:
                self.meta[name.lower()] = values.get("content", "") or ""
        if tag == "link":
            rel = (values.get("rel", "") or "").lower().split()
            href = values.get("href", "") or ""
            if "canonical" in rel:
                self.canonicals.append(href)
            if "stylesheet" in rel:
                self.stylesheets.append(href)
        if "id" in values:
            self.ids.append(values["id"] or "")
        if tag == "h1":
            self.h1_count += 1
        if tag == "a" and "skip-link" in (values.get("class", "") or "").split():
            self.skip_links.append(values.get("href", "") or "")
        if tag == "script" and not values.get("src"):
            script_type = (values.get("type") or "").split(";", 1)[0].strip().casefold()
            # application/ld+json is a non-executable data block, not inline JavaScript.
            if script_type != "application/ld+json":
                self.inline_scripts += 1
        if "style" in values:
            self.inline_styles += 1
        self.inline_event_handlers.extend(
            name for name in values if re.fullmatch(r"on[a-z]+", name.lower())
        )


class WebsiteExperienceTests(unittest.TestCase):
    def parse_page(self, relative: str) -> tuple[str, PageAudit]:
        path = PUBLIC / relative
        self.assertTrue(path.is_file(), f"Missing page: {relative}")
        source = path.read_text(encoding="utf-8")
        parser = PageAudit()
        parser.feed(source)
        parser.close()
        return source, parser

    def test_all_primary_pages_share_responsive_and_accessible_basics(self) -> None:
        for relative in CORE_PAGES:
            with self.subTest(page=relative):
                source, page = self.parse_page(relative)
                self.assertEqual(page.html_lang, "id")
                self.assertIn("width=device-width", page.meta.get("viewport", ""))
                self.assertTrue(page.meta.get("description", "").strip())
                self.assertEqual(len(page.canonicals), 1)
                self.assertTrue(page.canonicals[0].startswith("https://"))
                self.assertEqual(page.h1_count, 1)
                self.assertIn("/assets/css/experience.css", page.stylesheets)
                self.assertIn('/assets/js/motion.js', source)
                self.assertIn("main", page.ids)
                self.assertIn("#main", page.skip_links)
                self.assertEqual(page.inline_scripts, 0, "Scripts must be external to satisfy CSP.")
                self.assertEqual(page.inline_styles, 0, "Use the shared stylesheet instead of style attributes.")
                self.assertEqual(page.inline_event_handlers, [])
                self.assertIn('id="themeToggle"', source)
                self.assertIn('id="menuToggle"', source)

    def test_shared_stylesheet_contains_mobile_and_accessibility_rules(self) -> None:
        css = (PUBLIC / "assets" / "css" / "experience.css").read_text(encoding="utf-8")
        self.assertRegex(css, r"@media\s*\(max-width:\s*780px\)")
        self.assertRegex(css, r"@media\s*\(max-width:\s*700px\)")
        self.assertRegex(css, r"@media\s*\(max-width:\s*380px\)")
        self.assertIn("prefers-reduced-motion:reduce", css)
        self.assertIn(":focus-visible", css)
        self.assertIn("minmax(0,1fr)", css)

    def test_scroll_motion_is_progressive_and_respects_reduced_motion(self) -> None:
        script = (PUBLIC / "assets" / "js" / "motion.js").read_text(encoding="utf-8")
        css = (PUBLIC / "assets" / "css" / "experience.css").read_text(encoding="utf-8")
        self.assertIn("IntersectionObserver", script)
        self.assertIn("prefers-reduced-motion: reduce", script)
        self.assertIn(".liso-motion-ready .liso-reveal", css)
        self.assertIn("prefers-reduced-motion:reduce", css)
        self.assertNotIn("https://", script)

    def test_launcher_menu_is_shared_across_primary_pages(self) -> None:
        for relative in CORE_PAGES:
            with self.subTest(page=relative):
                source, _ = self.parse_page(relative)
                self.assertIn('href="/launcher/"', source)
                self.assertIn('id="navLinks"', source)
        launcher, page = self.parse_page("launcher/index.html")
        self.assertIn('href="/launcher/" aria-current="page"', launcher)
        self.assertIn("Linux Software Lab Center", launcher)
        self.assertIn("Development preview", launcher)
        self.assertIn("belum dipublikasikan", launcher.casefold())
        self.assertIn("https://github.com/M-TamDre07/Linux-Software-Lab/tree/main/apps/software-center", launcher)
        self.assertNotIn("https://github.com/M-TamDre07/Linux-Software-Lab/pull/22", launcher)
        self.assertIn("Panduan pengembangan", launcher)
        self.assertIn("/assets/css/launcher.css", launcher)
        self.assertEqual(page.canonicals, ["https://linux-software-lab.vercel.app/launcher/"])

    def test_catalogue_has_operable_search_and_filters(self) -> None:
        source, _ = self.parse_page("software/index.html")
        for identifier in (
            "softwareSearch", "statusFilters", "categoryFilter", "platformFilter",
            "compatibilityFilter", "architectureFilter", "sortFilter", "clearFilters",
            "catalogRefresh", "catalogCompatibilityStatus", "catalogExportCsv", "catalogExportJson",
            "catalogCopyFilters", "catalogExportStatus", "loadMore", "catalogSourceStatus",
        ):
            with self.subTest(control=identifier):
                self.assertIn(f'id="{identifier}"', source)
        self.assertIn('aria-live="polite"', source)
        self.assertIn('aria-pressed="true"', source)
        self.assertIn('id="catalogSourceStatus" class="catalog-source-status" role="status"', source)
        self.assertLess(source.index('src="/assets/js/catalog-contract.js"'), source.index('src="/assets/js/catalog-search.js"'))
        self.assertLess(source.index('src="/assets/js/catalog-search.js"'), source.index('src="/assets/js/site.js"'))
        renderer = (PUBLIC / "assets" / "js" / "site.js").read_text(encoding="utf-8")
        search = (PUBLIC / "assets" / "js" / "catalog-search.js").read_text(encoding="utf-8")
        self.assertIn("LSL_CATALOG_SEARCH", renderer)
        self.assertIn("fetchCompatibilityRegistry", renderer)
        self.assertIn("minimum_os", renderer)
        self.assertIn("5 * 60 * 1000", renderer)
        self.assertIn("trustedManifestUrl", renderer)
        self.assertIn("boundedDistance", search)
        self.assertIn("SYNONYMS", search)
        self.assertIn("exportFilteredCatalog", renderer)
        self.assertIn("copyCurrentFilters", renderer)
        self.assertIn("csvValue", renderer)
        self.assertIn("application/json;charset=utf-8", renderer)
        self.assertIn("menggunakan data statis website", renderer)
        self.assertIn("Katalog tidak dapat dimuat. Periksa koneksi lalu muat ulang halaman.", renderer)


    def test_paketscope_page_is_explicit_about_installation_state(self) -> None:
        source, _ = self.parse_page("software/paketscope.html")
        self.assertIn('id="install-status"', source)
        self.assertIn("Paket pengujian tersedia", source)
        self.assertIn("Status testing", source)
        self.assertIn("Unduh PaketScope .deb", source)
        self.assertIn("container CI Debian 13", source)
        self.assertIn("GUI/Polkit", source)
        manifest = (ROOT / "apps" / "paketscope" / "pyproject.toml").read_text(encoding="utf-8")
        app_version = next(line for line in manifest.splitlines() if line.startswith("version = ")).split('"')[1]
        self.assertIn(app_version, source)
        self.assertNotIn("apt install paketscope", source.lower())
        self.assertNotIn("curl | sudo", source.lower())


    def test_home_canonical_uses_verified_production_domain(self) -> None:
        _, home = self.parse_page("index.html")
        expected = "https://linux-software-lab.vercel.app/"
        self.assertEqual(home.canonicals, [expected])
        sitemap = (PUBLIC / "sitemap.xml").read_text(encoding="utf-8")
        robots = (PUBLIC / "robots.txt").read_text(encoding="utf-8")
        self.assertIn(expected, sitemap)
        self.assertIn("Sitemap: https://linux-software-lab.vercel.app/sitemap.xml", robots)
        self.assertNotIn("muhammadandrea.vercel.app", sitemap + robots)

    def test_catalogue_and_product_page_agree_on_paketscope_version(self) -> None:
        data = json.loads((PUBLIC / "data" / "software.json").read_text(encoding="utf-8"))
        app = next(row for row in data["software"] if row["id"] == "paketscope")
        page, _ = self.parse_page("software/paketscope.html")
        manifest = (ROOT / "apps" / "paketscope" / "pyproject.toml").read_text(encoding="utf-8")
        app_version = next(line for line in manifest.splitlines() if line.startswith("version = ")).split('"')[1]
        self.assertEqual(app["version"], app_version)
        self.assertIn(app_version, page)
        self.assertIn("PaketScope 3", page)
        self.assertEqual(app["status"], "testing")
        self.assertEqual(app["releaseUrl"], "")

    def test_website_and_launcher_share_one_distribution_index(self) -> None:
        website_catalog = PUBLIC / "data" / "software.json"
        bundled_catalog = ROOT / "apps" / "software-center" / "lsl_center" / "data" / "catalog.json"
        website_index = PUBLIC / "data" / "distribution-index.json"
        bundled_index = ROOT / "apps" / "software-center" / "lsl_center" / "data" / "distribution-index.json"
        self.assertEqual(website_catalog.read_bytes(), bundled_catalog.read_bytes())
        self.assertEqual(website_index.read_bytes(), bundled_index.read_bytes())

        catalog_data = json.loads(website_catalog.read_text(encoding="utf-8"))
        index_data = json.loads(website_index.read_text(encoding="utf-8"))
        catalog_ids = {item["id"] for item in catalog_data["software"]}
        index_ids = {item["id"] for item in index_data["products"]}
        self.assertEqual(catalog_ids, index_ids)

        sorot_page, _ = self.parse_page("software/sorot.html")
        script = (PUBLIC / "assets" / "js" / "sorot-downloads.js").read_text(encoding="utf-8")
        self.assertIn('data-download-data="/data/distribution-index.json"', sorot_page)
        self.assertIn("distribution-index.json", script)
        self.assertIn("trustedManifestURL", script)
        self.assertNotIn("sorot-downloads.json", sorot_page + script)

        product_schema = json.loads(
            (PUBLIC / "data" / "distribution-index.schema.json").read_text(encoding="utf-8")
        )
        self.assertIn("planned_targets", product_schema["properties"]["products"]["items"]["properties"])
        sorot = next(item for item in index_data["products"] if item["id"] == "sorot")
        arch_target = next(target for target in sorot["planned_targets"] if target["distribution_id"] == "arch")
        release_index = json.loads(
            (ROOT / "apps" / "sorot" / "releases" / "index.json").read_text(encoding="utf-8")
        )
        self.assertEqual(arch_target["version"], release_index["planned_targets"][0]["version"])
        self.assertEqual(arch_target["status"], "planned")

        for product in index_data["products"]:
            for reference in product["manifests"]:
                relative = Path("apps") / product["id"] / "releases" / reference["version"] / "release.json"
                canonical_manifest = ROOT / relative
                bundled_manifest = (
                    ROOT / "apps" / "software-center" / "lsl_center" / "data"
                    / "manifests" / product["id"] / reference["version"] / "release.json"
                )
                self.assertTrue(canonical_manifest.is_file(), str(relative))
                self.assertEqual(canonical_manifest.read_bytes(), bundled_manifest.read_bytes())


    def test_editorial_brand_and_two_column_card_layout_are_restored(self) -> None:
        experience = (PUBLIC / "assets" / "css" / "experience.css").read_text(encoding="utf-8")
        self.assertIn("--accent:#246bfe", experience)
        self.assertNotIn("--accent:#285fca", experience)
        self.assertIn(".problem-grid,.principle-grid", experience)
        self.assertIn("grid-template-columns:repeat(2,minmax(0,1fr))", experience)
        self.assertIn("filter:blur(6px)", experience)
        self.assertIn(".liso-motion-ready .liso-reveal.is-visible", experience)
        self.assertIn(".creator-panel {", experience)
        self.assertIn(".creator-recognition", experience)

    def test_skeleton_loading_and_shared_motion_cover_all_public_pages(self) -> None:
        pages = (
            "index.html",
            "launcher/index.html",
            "security/sorot-withdrawal.html",
            "software/index.html",
            "software/paketscope.html",
            "software/sorot.html",
        )
        for relative in pages:
            source = (PUBLIC / relative).read_text(encoding="utf-8")
            self.assertIn('class="site-loading-skeleton"', source, relative)
            self.assertIn('/assets/css/site-effects.css', source, relative)
            self.assertIn('/assets/js/site-effects.js', source, relative)

        loader_css = (PUBLIC / "assets" / "css" / "site-effects.css").read_text(encoding="utf-8")
        loader_js = (PUBLIC / "assets" / "js" / "site-effects.js").read_text(encoding="utf-8")
        self.assertIn("@keyframes lisoSkeletonSweep", loader_css)
        self.assertIn("prefers-reduced-motion:reduce", loader_css)
        self.assertIn("prefers-reduced-motion: reduce", loader_js)
        self.assertNotIn("spinner", loader_css.lower())
        home = (PUBLIC / "index.html").read_text(encoding="utf-8")
        self.assertIn('<script src="/assets/js/maintainer-profile.js" defer></script>', home)
        self.assertIn('<script src="/assets/js/motion.js" defer></script>', home)

    def test_admin_turnstile_idle_session_and_monitoring_contract(self) -> None:
        admin_html = (PUBLIC / "admin" / "index.html").read_text(encoding="utf-8")
        admin_js = (PUBLIC / "assets" / "js" / "admin.js").read_text(encoding="utf-8")
        otp_api = (ROOT / "api" / "admin-telegram-otp.js").read_text(encoding="utf-8")
        migration = (ROOT / "supabase" / "migrations" / "20261230_admin_session_idle_timeout.sql").read_text(encoding="utf-8")
        wrangler = (ROOT / "monitoring" / "wrangler.toml").read_text(encoding="utf-8")
        worker = (ROOT / "monitoring" / "worker.js").read_text(encoding="utf-8")

        self.assertIn("challenges.cloudflare.com/turnstile/v0/api.js", admin_html)
        self.assertIn('id="turnstileWidget"', admin_html)
        self.assertIn("getTurnstileToken()", admin_js)
        self.assertIn("otpRequest('send-otp', { turnstileToken })", admin_js)
        self.assertIn("challenges.cloudflare.com/turnstile/v0/siteverify", otp_api)
        self.assertIn("result.hostname !== 'linux-software-lab.vercel.app'", otp_api)
        self.assertIn("result.action !== 'admin_login'", otp_api)
        self.assertIn("TURNSTILE_SECRET_KEY", otp_api)
        self.assertNotIn("TURNSTILE_SECRET_KEY", admin_js)

        self.assertIn("ADD COLUMN IF NOT EXISTS last_activity_at", migration)
        self.assertIn("interval '12 hours'", migration)
        self.assertIn("interval '15 minutes'", migration)
        self.assertIn("touch_lsl_admin_session", migration)
        self.assertIn("last_activity_at > now() - interval '15 minutes'", migration)

        self.assertIn('cron = ["*/5 * * * *"]', wrangler)
        self.assertIn("TELEGRAM_BOT_TOKEN", worker)
        self.assertIn("TELEGRAM_CHAT_ID", worker)
        self.assertIn("Tama Andrea Studio", worker)
        self.assertIn("linux-software-lab.vercel.app", worker)
        self.assertIn("consecutiveFailures", worker)

    def test_public_content_pages_have_well_formed_script_tags(self) -> None:
        for relative in ("launcher/index.html", "software/index.html", "software/paketscope.html", "software/sorot.html"):
            source = (PUBLIC / relative).read_text(encoding="utf-8")
            tags = re.findall(r"<script\\b[^>]*>", source, re.IGNORECASE)
            for tag in tags:
                self.assertTrue(tag.rstrip().endswith(">"), relative)
            self.assertNotRegex(source, r'<script[^>]+src="[^"]+"\\s*<script')
            self.assertNotRegex(source, r'defer</script>\\s*defer</script>')



if __name__ == "__main__":
    unittest.main()
