import hashlib
import json
import shutil
import subprocess
import sys
import unittest
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT / "public"
SOROT_ROOT = ROOT / "apps" / "sorot"
RELEASES = SOROT_ROOT / "releases"


class SorotDistributionIntegrationTests(unittest.TestCase):
    def test_release_index_matches_version_manifests_and_real_files(self):
        index = json.loads((RELEASES / "index.json").read_text(encoding="utf-8"))
        self.assertEqual(index["schema_version"], 1)
        self.assertEqual(index["product"], "Sorot")
        self.assertEqual(len(index["versions"]), 1, "Only one approved Sorot version may be public.")
        self.assertEqual(index["versions"][0]["version"], "1.0.23")
        latest = index["versions"][-1]
        self.assertEqual(latest["version"], "1.0.23")
        self.assertEqual(latest["status"], "released")
        self.assertEqual(latest["channel"], "stable")

        indexed_versions = [item["version"] for item in index["versions"]]
        self.assertEqual(indexed_versions, ["1.0.23"])
        version_dirs = sorted(
            path.name for path in RELEASES.iterdir()
            if path.is_dir() and path.name[:1].isdigit()
        )
        self.assertEqual(version_dirs, ["1.0.23"], "Withdrawn version folders must not remain in the active tree.")
        mirror_root = ROOT / "apps" / "software-center" / "lsl_center" / "data" / "manifests" / "sorot"
        mirror_dirs = sorted(path.name for path in mirror_root.iterdir() if path.is_dir())
        self.assertEqual(mirror_dirs, ["1.0.23"], "Offline Software Center must only mirror the approved stable manifest.")

        for entry in index["versions"]:
            version = entry["version"]
            release_dir = RELEASES / version
            manifest = json.loads((release_dir / "release.json").read_text(encoding="utf-8"))
            self.assertEqual(manifest["version"], version)
            self.assertEqual(manifest["product"], "Sorot")
            self.assertEqual(manifest["status"], entry["status"])
            self.assertEqual(manifest["channel"], entry["channel"])

            artifact_formats = []
            checksums = {}
            for line in (release_dir / "SHA256SUMS").read_text(encoding="utf-8").splitlines():
                if line.strip():
                    digest, filename = line.split("  ", 1)
                    checksums[filename] = digest

            for artifact in manifest["artifacts"]:
                artifact_formats.append(artifact["format"])
                path = release_dir / artifact["file"]
                self.assertTrue(path.is_file(), f"Missing real artifact: {path}")
                actual_sha = hashlib.sha256(path.read_bytes()).hexdigest()
                self.assertEqual(actual_sha, artifact["sha256"], artifact["file"])
                self.assertEqual(actual_sha, checksums.get(artifact["file"]), artifact["file"])

            self.assertEqual(set(artifact_formats), set(entry["formats"]))
            self.assertEqual(set(checksums), {artifact["file"] for artifact in manifest["artifacts"]})

    def test_website_distribution_index_points_to_immutable_release_manifests(self):
        data = json.loads((PUBLIC / "data" / "distribution-index.json").read_text(encoding="utf-8"))
        index = json.loads((RELEASES / "index.json").read_text(encoding="utf-8"))
        website_product = next(item for item in data["products"] if item["id"] == "sorot")
        website_manifests = {item["version"]: item["url"] for item in website_product["manifests"]}
        indexed_versions = {item["version"] for item in index["versions"]}
        self.assertEqual(set(website_manifests), indexed_versions)
        self.assertEqual(list(website_manifests), ["1.0.23"])

        for version, url in website_manifests.items():
            expected_suffix = f"/apps/sorot/releases/{version}/release.json"
            self.assertTrue(url.endswith(expected_suffix))
            manifest_path = RELEASES / version / "release.json"
            manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
            self.assertEqual(manifest["version"], version)
            self.assertEqual(manifest["product"], "Sorot")
            self.assertEqual(manifest["status"], next(item for item in index["versions"] if item["version"] == version)["status"])


    def test_arch_is_marked_planned_until_a_real_package_exists(self):
        index = json.loads((RELEASES / "index.json").read_text(encoding="utf-8"))
        web_data = json.loads((PUBLIC / "data" / "distribution-index.json").read_text(encoding="utf-8"))
        arch = next(item for item in web_data["distributions"] if item["id"] == "arch")
        self.assertEqual(arch["package_format"], "pkg.tar.zst")
        sorot = next(item for item in web_data["products"] if item["id"] == "sorot")
        planned = next(item for item in sorot["planned_targets"] if item["distribution_id"] == "arch")
        self.assertEqual(planned["version"], index["planned_targets"][0]["version"])
        self.assertEqual(planned["status"], "planned")

        all_formats = {
            artifact["format"]
            for item in index["versions"]
            for artifact in json.loads((RELEASES / item["version"] / "release.json").read_text(encoding="utf-8"))["artifacts"]
        }
        self.assertNotIn("pkg.tar.zst", all_formats)
        legacy_planned = next(item for item in index["planned_targets"] if item["distribution"] == "Arch Linux")
        self.assertEqual(legacy_planned["version"], index["planned_targets"][0]["version"])
        self.assertEqual(legacy_planned["status"], "planned")

    def test_public_distribution_index_is_generated_from_the_release_index(self):
        script = ROOT / "scripts" / "sync_distribution_index.py"
        self.assertTrue(script.is_file())
        result = subprocess.run(
            ["python", str(script), "--check"],
            capture_output=True, text=True, check=False,
        )
        self.assertEqual(result.returncode, 0, result.stderr)


    def test_sorot_display_version_is_generated_from_authoritative_release_index(self):
        index = json.loads((RELEASES / "index.json").read_text(encoding="utf-8"))
        latest = index["versions"][-1]
        suffix = {
            "alpha": "Alpha",
            "beta": "Beta",
            "rc": "RC",
            "stable": "",
            "development": "Development",
        }[latest["channel"]]
        expected = f"{latest['version']} {suffix}".strip()

        catalogue_paths = (
            PUBLIC / "data" / "software.json",
            ROOT / "apps" / "software-center" / "lsl_center" / "data" / "catalog.json",
        )
        for path in catalogue_paths:
            data = json.loads(path.read_text(encoding="utf-8"))
            sorot = next(item for item in data["software"] if item["id"] == "sorot")
            self.assertEqual(sorot["version"], expected, str(path))

    def test_latest_stable_release_has_a_qa_report_link(self):
        manifest = json.loads((RELEASES / "1.0.23" / "release.json").read_text(encoding="utf-8"))
        report = RELEASES / "1.0.23" / "TEST-REPORT.md"
        self.assertEqual(manifest["channel"], "stable")
        self.assertTrue(report.is_file())
        self.assertTrue(manifest["test_report_url"].endswith("/apps/sorot/releases/1.0.23/TEST-REPORT.md"))

    def test_sorot_page_has_distribution_selector_and_terminal_helper(self):
        page = (PUBLIC / "software" / "sorot.html").read_text(encoding="utf-8")
        script = (PUBLIC / "assets" / "js" / "sorot-downloads.js").read_text(encoding="utf-8")
        self.assertIn('id="sorotDistro"', page)
        self.assertIn('id="terminal-install"', page)
        self.assertIn("bash /tmp/sorot-install.sh --version 1.0.23 --dry-run", page)
        self.assertIn("jangan menjalankan skrip dengan", page.lower())
        self.assertNotIn('class="sorot-release-archive"', script)
        self.assertNotIn("Riwayat versi sebelumnya", script)
        self.assertNotIn("sorotVersionSearch", page)
        self.assertNotIn("sorotStatusFilter", page)
        self.assertIn("releaseIndex.versions.length !== 1", script)
        self.assertIn("Only Sorot 1.0.23 Stable", script)
        self.assertIn("version !== '1.0.23'", script)
        self.assertIn("security/sorot-withdrawal.html", page)
        self.assertIn('sorot-downloads.js?v=5" defer></script>', page)
        self.assertIn("PEMBERITAHUAN KEAMANAN", page)
        self.assertIn('value="debian-13"', page)
        self.assertIn('— Pilih distro Linux secara manual —', page)
        self.assertIn("artifactMatchesDistro", script)
        self.assertIn("distro.id === 'debian-13'", script)
        self.assertIn("distroSelect.value = ''", script)
        self.assertIn('data-download-data="/data/distribution-index.json"', page)
        self.assertIn('/assets/js/sorot-downloads.js', page)
        distribution_index = json.loads((PUBLIC / "data" / "distribution-index.json").read_text(encoding="utf-8"))
        self.assertIn("browser", distribution_index["detection_policy"])
        self.assertIn("distribution-index.json", script)
        self.assertIn("apps/sorot/releases/index.json", script)
        self.assertIn("!['released', 'testing', 'archived'].includes(reference.status)", script)
        self.assertIn("python-wheel", script)
        self.assertIn("apps/sorot/releases/index.json", script)
        self.assertIn("trustedManifestURL", script)
        self.assertNotIn("sorot-downloads.json", page + script)
        self.assertIn("availability", script)
        # Every visible install CTA must go through the distro-aware selector.
        self.assertIn('href="#downloads">Pilih format yang sesuai dengan distro', page)
        self.assertNotIn("sorot_0.5.0_all.deb", page)
        self.assertNotIn("0.9.0", page)
        self.assertNotIn("0.8.0", page)
        self.assertIn('id="sorotLatestVersion"', page)
        self.assertIn('id="downloads" data-download-data="/data/distribution-index.json"', page)
        self.assertIn("BUKAN", (PUBLIC / "assets" / "images" / "sorot-preview.svg").read_text(encoding="utf-8"))

    def test_terminal_helper_checks_os_release_manifest_and_checksum(self):
        helper = SOROT_ROOT / "install.sh"
        source = helper.read_text(encoding="utf-8")
        self.assertIn("/etc/os-release", source)
        self.assertIn("release.json", source)
        self.assertIn("sha256sum", source)
        self.assertIn("pacman -U", source)
        self.assertIn('"x86_64": {"x86_64", "amd64"}', source)
        self.assertIn("No .pkg.tar.zst artifact is published", source)
        self.assertIn("Only Sorot 1.0.23 Stable is available", source)
        self.assertIn("only Sorot 1.0.23 Stable is approved for public distribution", source)
        self.assertNotIn("ASSUME_YES", source)
        self.assertNotIn("--yes", source)
        if shutil.which("bash"):
            syntax = subprocess.run(["bash", "-n", str(helper)], capture_output=True, text=True, check=False)
            self.assertEqual(syntax.returncode, 0, syntax.stderr)
            help_result = subprocess.run(["bash", str(helper), "--help"], capture_output=True, text=True, check=False)
            self.assertEqual(help_result.returncode, 0, help_result.stderr)
            self.assertIn("--detect", help_result.stdout)
            self.assertIn("--list", help_result.stdout)
        if shutil.which("node"):
            js_check = subprocess.run(
                ["node", "--check", str(PUBLIC / "assets" / "js" / "sorot-downloads.js")],
                capture_output=True, text=True, check=False,
            )
            self.assertEqual(js_check.returncode, 0, js_check.stderr)

    def test_all_indexed_release_manifests_are_mirrored_for_offline_launcher(self):
        index = json.loads((PUBLIC / "data" / "distribution-index.json").read_text(encoding="utf-8"))
        bundle_root = ROOT / "apps" / "software-center" / "lsl_center" / "data" / "manifests"
        for product in index["products"]:
            for reference in product["manifests"]:
                canonical = ROOT / "apps" / product["id"] / "releases" / reference["version"] / "release.json"
                bundled = bundle_root / product["id"] / reference["version"] / "release.json"
                self.assertTrue(canonical.is_file(), str(canonical))
                self.assertTrue(bundled.is_file(), str(bundled))
                self.assertEqual(canonical.read_bytes(), bundled.read_bytes())

        result = subprocess.run(
            [sys.executable, str(ROOT / "scripts" / "sync_distribution_index.py"), "--check"],
            capture_output=True,
            text=True,
            check=False,
        )
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)

    def test_product_catalogue_uses_the_shared_card_renderer_and_styles(self):
        catalogue = (PUBLIC / "software" / "index.html").read_text(encoding="utf-8")
        renderer = (PUBLIC / "assets" / "js" / "site.js").read_text(encoding="utf-8")
        styles = (PUBLIC / "assets" / "css" / "experience.css").read_text(encoding="utf-8")
        standard = (ROOT / "docs" / "PRODUCT_UI_STANDARD.md").read_text(encoding="utf-8")
        self.assertIn('id="softwareGrid"', catalogue)
        self.assertIn("const cardMarkup = (app, index) =>", renderer)
        self.assertIn("class=\"software-card\"", renderer)
        self.assertIn(".software-card", styles)
        self.assertIn(".software-preview", styles)
        self.assertIn("cardMarkup()", standard)

        self.assertIn("PRODUCT_UI_STANDARD.md", (ROOT / "docs" / "ADDING_SOFTWARE.md").read_text(encoding="utf-8"))
        detail_pages = sorted(path for path in (PUBLIC / "software").glob("*.html") if path.name != "index.html")
        self.assertTrue(detail_pages, "At least one product detail page must exist.")
        for path in detail_pages:
            with self.subTest(page=path.name):
                page = path.read_text(encoding="utf-8")
                self.assertIn('/assets/css/experience.css', page)
                self.assertIn('class="container detail-layout"', page)
                self.assertIn('class="detail-art"', page)

    def test_paketscope_release_guidance_exposes_dev5_artifacts_and_limits(self):
        page = (PUBLIC / "software" / "paketscope.html").read_text(encoding="utf-8")
        readme = (ROOT / "apps" / "paketscope" / "README.md").read_text(encoding="utf-8")
        self.assertIn("paketscope_3.0.0~dev5-1_all.deb", page)
        self.assertIn("SHA256SUMS", page)
        self.assertIn("bukan rilis stable", page.lower())
        self.assertIn("python -m pip install -e", readme)
        self.assertIn("PaketScope", readme)


    def test_paketscope_release_index_matches_distribution_metadata_and_checksums(self):
        index_path = ROOT / "apps" / "paketscope" / "releases" / "index.json"
        index = json.loads(index_path.read_text(encoding="utf-8"))
        self.assertEqual(index["product"], "PaketScope")
        self.assertEqual(index["versions"][-1]["version"], "4.0.0.dev3")

        distribution = json.loads((PUBLIC / "data" / "distribution-index.json").read_text(encoding="utf-8"))
        product = next(item for item in distribution["products"] if item["id"] == "paketscope")
        references = {item["version"]: item["url"] for item in product["manifests"]}
        self.assertEqual(set(references), {item["version"] for item in index["versions"]})

        release_root = ROOT / "apps" / "paketscope" / "releases"
        for entry in index["versions"]:
            version = entry["version"]
            manifest_path = release_root / version / "release.json"
            manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
            self.assertEqual(manifest["version"], version)
            self.assertEqual(manifest["product"], "PaketScope")
            self.assertEqual(manifest["status"], entry["status"])
            self.assertEqual(manifest["channel"], entry["channel"])
            self.assertTrue(references[version].endswith(f"/apps/paketscope/releases/{version}/release.json"))
            self.assertEqual(
                {artifact["format"] for artifact in manifest["artifacts"]},
                set(entry["formats"]),
            )
            sums = {}
            for line in (release_root / version / "SHA256SUMS").read_text(encoding="utf-8").splitlines():
                if line.strip():
                    digest, filename = line.split("  ", 1)
                    sums[filename] = digest
            for artifact in manifest["artifacts"]:
                artifact_path = release_root / version / artifact["file"]
                self.assertTrue(artifact_path.is_file(), str(artifact_path))
                digest = hashlib.sha256(artifact_path.read_bytes()).hexdigest()
                self.assertEqual(digest, artifact["sha256"])
                self.assertEqual(digest, sums.get(artifact["file"]))

        bundled = ROOT / "apps" / "software-center" / "lsl_center" / "data" / "manifests" / "paketscope" / "4.0.0.dev3" / "release.json"
        self.assertEqual(bundled.read_bytes(), (release_root / "4.0.0.dev3" / "release.json").read_bytes())

    def test_installation_and_compatibility_guide_matches_published_scope(self):
        guide = (ROOT / "docs" / "INSTALLATION_AND_COMPATIBILITY.md").read_text(encoding="utf-8")
        distribution = (SOROT_ROOT / "DISTRIBUTION.md").read_text(encoding="utf-8")
        self.assertIn("Sorot 1.0.23", guide)
        self.assertIn("Debian 13", guide)
        self.assertIn("Arch Linux", guide)
        self.assertIn("check_live_integrations.py", guide)
        self.assertIn("Supabase", guide)
        self.assertIn("Vercel", guide)
        self.assertIn("bash /tmp/sorot-install.sh --version 1.0.23 --dry-run", distribution)
        self.assertIn("Jangan jalankan skrip installer itu sendiri dengan", distribution)


if __name__ == "__main__":
    unittest.main()
