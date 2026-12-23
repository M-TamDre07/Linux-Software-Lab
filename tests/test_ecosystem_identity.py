import pathlib
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]

class EcosystemIdentityTests(unittest.TestCase):
    def test_public_site_links_to_maintainer_profile(self):
        html = (ROOT / 'public' / 'index.html').read_text(encoding='utf-8')
        self.assertIn('https://tamaandrea.vercel.app/#about', html)
        self.assertIn('Profil maintainer', html)

    def test_organization_schema_identifies_maintainer(self):
        html = (ROOT / 'public' / 'index.html').read_text(encoding='utf-8')
        self.assertIn('"founder"', html)
        self.assertIn('"name": "Muhammad Andreatama"', html)

    def test_readme_explains_distinct_site_roles_and_backend_federation(self):
        readme = (ROOT / 'README.md').read_text(encoding='utf-8')
        self.assertIn('Profil maintainer dan ekosistem', readme)
        self.assertIn('https://tamaandrea.vercel.app/', readme)
        self.assertIn('Integrasi backend lintas website', readme)
        self.assertIn('read-only', readme)

    def test_maintainer_panel_uses_official_liso_brand_asset(self):
        html = (ROOT / 'public' / 'index.html').read_text(encoding='utf-8')
        self.assertIn('id="maintainerProfile"', html)
        self.assertIn('/assets/images/linux-software-lab.svg', html)
        self.assertTrue((ROOT / 'public' / 'assets' / 'images' / 'linux-software-lab.svg').is_file())

    def test_public_profile_loader_uses_read_only_tama_endpoint(self):
        script = (ROOT / 'public' / 'assets' / 'js' / 'maintainer-profile.js').read_text(encoding='utf-8')
        self.assertIn('https://tamaandrea.vercel.app/api/ecosystem?view=profile', script)
        self.assertIn("credentials: 'omit'", script)
        self.assertIn("mode: 'cors'", script)

    def test_csp_allows_only_the_tama_profile_backend_origin(self):
        import json
        config = json.loads((ROOT / 'vercel.json').read_text(encoding='utf-8'))
        rule = next(item for item in config['headers'] if item['source'] == '/(.*)')
        csp = next(item['value'] for item in rule['headers'] if item['key'] == 'Content-Security-Policy')
        self.assertIn('https://tamaandrea.vercel.app', csp)
        self.assertNotIn('https://*.vercel.app', csp)

if __name__ == '__main__':
    unittest.main()
