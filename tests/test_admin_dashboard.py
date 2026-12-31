"""Security and usability regression checks for the private admin workspace."""
from __future__ import annotations

import unittest
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT / "public"


class AdminMarkupAudit(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.ids: list[str] = []
        self.scripts: list[str] = []
        self.stylesheets: list[str] = []
        self.inline_scripts = 0
        self.inline_handlers: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        values = dict(attrs)
        if values.get("id"):
            self.ids.append(values["id"] or "")
        if tag == "script":
            source = values.get("src", "")
            if source:
                self.scripts.append(source or "")
            elif (values.get("type") or "").casefold() != "application/ld+json":
                self.inline_scripts += 1
        if tag == "link" and "stylesheet" in (values.get("rel", "") or "").split():
            self.stylesheets.append(values.get("href", "") or "")
        self.inline_handlers.extend(name for name in values if name.lower().startswith("on"))


class AdminDashboardTests(unittest.TestCase):
    def test_private_dashboard_uses_shared_design_and_has_one_app_management_tab(self) -> None:
        source = (PUBLIC / "admin" / "index.html").read_text(encoding="utf-8")
        parser = AdminMarkupAudit()
        parser.feed(source)
        self.assertIn('name="robots" content="noindex,nofollow,noarchive"', source)
        self.assertIn('href="https://linux-software-lab.vercel.app/admin/"', source)
        self.assertIn('/assets/css/experience.css', parser.stylesheets)
        self.assertIn('/assets/css/admin.css', parser.stylesheets)
        self.assertIn('/assets/css/admin-apps.css', parser.stylesheets)
        self.assertIn('/assets/js/supabase-config.js', parser.scripts)
        self.assertIn('/assets/js/admin.js', parser.scripts)
        self.assertIn('/assets/js/admin-apps.js', parser.scripts)
        self.assertIn('id="adminAppsPanel"', source)
        self.assertIn('data-admin-view="apps"', source)
        self.assertEqual(parser.inline_scripts, 0)
        self.assertEqual(parser.inline_handlers, [])
        self.assertEqual(parser.ids.count("main"), 1)
        self.assertEqual(parser.ids.count("loginForm"), 1)
        self.assertEqual(parser.ids.count("catalogRows"), 1)
        self.assertEqual(parser.ids.count("adminAppsPanel"), 1)
        self.assertNotIn('/admin/submissions.html', source)
        self.assertNotIn('/developer/', source)
        self.assertNotIn("sb_secret_", source)

    def test_admin_login_and_app_management_require_server_side_checks(self) -> None:
        admin_js = (PUBLIC / "assets" / "js" / "admin.js").read_text(encoding="utf-8")
        apps_js = (PUBLIC / "assets" / "js" / "admin-apps.js").read_text(encoding="utf-8")
        login_api = (ROOT / "api" / "admin-login.js").read_text(encoding="utf-8")
        app_api = (ROOT / "api" / "admin-apps.js").read_text(encoding="utf-8")
        self.assertIn("/api/admin-login", admin_js)
        self.assertIn("admin_login", login_api)
        self.assertIn("verifyTurnstile", login_api)
        self.assertIn("lsl-admin-authenticated", admin_js)
        self.assertIn("lsl-admin-unauthenticated", admin_js)
        self.assertIn("requireAdmin", app_api)
        self.assertIn("admin_app_create", app_api)
        self.assertIn("lsl-submission-quarantine", apps_js)
        self.assertIn("credentials: 'omit'", apps_js)
        self.assertNotIn("service_role", apps_js)
        self.assertNotIn("sb_secret_", apps_js)

    def test_catalog_mirror_remains_read_only_from_dashboard_browser(self) -> None:
        script = (PUBLIC / "assets" / "js" / "admin.js").read_text(encoding="utf-8")
        docs = (ROOT / "docs" / "ADMIN_DASHBOARD.md").read_text(encoding="utf-8")
        self.assertNotIn("method: 'PATCH'", script)
        self.assertNotIn("method: 'PUT'", script)
        self.assertNotIn("method: 'DELETE'", script)
        self.assertIn("public/data/software.json", docs)
        self.assertIn("pull request", docs.casefold())
        self.assertIn("active", docs.casefold())

    def test_admin_styles_include_responsive_and_reduced_motion_rules(self) -> None:
        css = (PUBLIC / "assets" / "css" / "admin.css").read_text(encoding="utf-8")
        self.assertIn("@media(max-width:780px)", css)
        self.assertIn("@media(max-width:700px)", css)
        self.assertIn("@media(max-width:380px)", css)
        self.assertIn("prefers-reduced-motion:reduce", css)
        self.assertIn("[hidden]{display:none!important}", css)

    def test_private_workspace_has_no_public_intake_entrypoints(self) -> None:
        removed = [
            PUBLIC / "developer" / "index.html",
            PUBLIC / "admin" / "submissions.html",
            ROOT / "api" / "developer-submissions.js",
            ROOT / "api" / "admin-submissions.js",
        ]
        for path in removed:
            self.assertFalse(path.exists(), str(path))
        robots = (PUBLIC / "robots.txt").read_text(encoding="utf-8")
        self.assertIn("Disallow: /admin/", robots)
        self.assertIn("Disallow: /developer/", robots)


if __name__ == "__main__":
    unittest.main()
