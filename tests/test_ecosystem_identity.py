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

    def test_readme_explains_distinct_site_roles(self):
        readme = (ROOT / 'README.md').read_text(encoding='utf-8')
        self.assertIn('Profil maintainer dan ekosistem', readme)
        self.assertIn('https://tamaandrea.vercel.app/', readme)

if __name__ == '__main__':
    unittest.main()
